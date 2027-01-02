import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import {
	button,
	dialog,
	doc,
	ENTRY_VERSION,
	editorContext,
	entry,
	failure,
	fakeRevisions,
	openHistory,
	revision,
	row,
} from "./__test__/harness.tsx";

const RESTORE = "이 버전으로 복원";
const REMOVE = "이력 삭제";

/** 확인 창을 열고 확정 단추를 준다. */
async function confirmButton(action: string, name: string) {
	await button(action).click();
	return dialog().getByRole("button", { name, exact: true });
}

/** 끝내기 전까지 답하지 않는 응답. */
function held<T>() {
	let settle = { resolve: (_value: T) => {}, reject: (_error: Error) => {} };
	const promise = new Promise<T>((resolve, reject) => {
		settle = { resolve, reject };
	});
	return { promise, ...settle };
}

test("REV-ADM-7 오른쪽 목록에서 이력을 고르면 왼쪽 문서 도화지에 달라진 내용이 인라인으로 표시되고 원본 보기로 전환할 수 있다", async () => {
	const old = { slug: "old-slug", fields: { title: "옛 제목", summary: "같은 요약" }, body: doc("옛 본문") };
	const revisions = fakeRevisions([revision(1, old)]);
	openHistory(
		revisions,
		editorContext({
			draft: { slug: "new-slug", fields: { title: "새 제목", summary: "같은 요약" }, body: doc("새 본문") },
		}),
	);
	const marks = (tag: "ins" | "del") => [...document.querySelectorAll(tag)].map((mark) => mark.textContent);
	// REV-ADM-7.2
	await expect.poll(() => page.getByText("슬러그").element()).toBeVisible();
	// REV-ADM-7.1
	expect(revisions.get.mock.calls.map(([input]) => input)).toEqual([{ id: "r1" }]);
	// REV-ADM-7.2
	expect([marks("del"), marks("ins")]).toEqual([
		["새", "new-slug", "새"],
		["옛", "old-slug", "옛"],
	]);
	// REV-ADM-7.2
	expect(page.getByText("요약", { exact: true }).elements()).toHaveLength(0);
	await page.getByText("원본 보기").click();
	// REV-ADM-7.3
	await expect.poll(() => page.getByText("같은 요약").element()).toBeVisible();
	// REV-ADM-7.3
	await expect.poll(() => page.getByText("옛 본문").element()).toBeVisible();
	// REV-ADM-7.3
	expect([...marks("del"), ...marks("ins")]).toEqual([]);
});

test("REV-ADM-8 복원하면 빠지거나 유지되는 내용이 있을 때 시험 실행으로 복원 확인 창에 미리 알려 준다", async () => {
	const revisions = fakeRevisions(
		[revision(1)],
		[
			{ kind: "dropped_field", path: "legacy" },
			{ kind: "slug_conflict", requested: "slug-1", kept: "now" },
		],
	);
	openHistory(revisions);
	// REV-ADM-8.1
	await expect.poll(() => button(RESTORE).element()).toBeEnabled();
	// REV-ADM-8.1
	expect(revisions.check.mock.calls).toEqual([
		[{ id: "r1", expected_version: ENTRY_VERSION }, expect.objectContaining({ dryRun: true })],
	]);
	// REV-ADM-8.1
	expect(document.querySelectorAll("[role=alert], [role=status], output")).toHaveLength(0);
	await button(RESTORE).click();
	// REV-ADM-8.2
	await expect.poll(() => dialog().getByRole("listitem").filter({ hasText: "legacy" }).element()).toBeVisible();
	// REV-ADM-8.2
	await expect
		.poll(() => dialog().getByRole("listitem").filter({ hasText: "현재 주소를 유지해요" }).element())
		.toBeVisible();
});

test("REV-ADM-9 이 버전으로 복원은 확인 창을 거쳐 편집 세션의 쓰기 줄 안에서 복원해 초안으로 돌아간다", async () => {
	const revisions = fakeRevisions([revision(1)]);
	const { onClose, replaceEntry } = openHistory(revisions);
	await (await confirmButton(RESTORE, "복원")).click();
	// REV-ADM-9.3
	await expect.poll(() => onClose.mock.calls.length).toBe(1);
	// REV-ADM-9.1
	expect(revisions.restore.mock.calls).toEqual([[{ id: "r1", expected_version: ENTRY_VERSION }]]);
	// REV-ADM-9.2
	expect(replaceEntry.mock.settledResults).toEqual([{ type: "fulfilled", value: revisions.restored }]);
});

test("REV-ADM-10 현재 초안과 달라진 내용이 없는 이력을 열면 변경 없음 안내가 표시된다", async () => {
	const { slug, fields, body } = revision(1);
	openHistory(fakeRevisions([revision(1)]), editorContext({ draft: { slug, fields, body } }));
	// REV-ADM-10.1
	await expect.poll(() => page.getByText("현재 작업본과 달라진 내용이 없어요").element()).toBeVisible();
});

test("REV-ADM-11 이력 삭제는 확인 창을 거쳐 실행되고 성공하면 목록에서 해당 이력을 지우고 남은 이력으로 전환한다", async () => {
	const revisions = fakeRevisions([revision(1), revision(2)]);
	openHistory(revisions);
	await row(1).click();
	const confirm = await confirmButton(REMOVE, "삭제");
	await confirm.findElement();
	// REV-ADM-11.1
	expect(revisions.delete).not.toHaveBeenCalled();
	await confirm.click();
	// REV-ADM-11.3
	await expect.poll(() => row(1).query()).not.toBeInTheDocument();
	// REV-ADM-11.3
	await expect.poll(() => row(2).element()).toHaveAttribute("aria-current", "true");
	// REV-ADM-11.2
	expect(revisions.delete.mock.calls.map(([input]) => input)).toEqual([{ id: "r1" }]);
});

test("REV-ADM-12 복원이 충돌이나 잘못된 요청이나 없는 대상 오류로 실패하면 모드를 유지한 채 오류를 안내하고 편집기 초안을 바꾸지 않는다", async () => {
	const revisions = fakeRevisions([revision(1)]);
	const { onClose, replaceEntry } = openHistory(revisions);
	const fail = async (code: string) => {
		revisions.restore.mockRejectedValueOnce(failure(code));
		await (await confirmButton(RESTORE, "복원")).click();
		return dialog().getByRole("alert");
	};
	const conflict = await fail("CONFLICT");
	// REV-ADM-12.1
	await expect.poll(() => conflict.element()).toMatchTextContent("다른 곳에서 먼저 저장했어요");
	// REV-ADM-12.1
	await expect.poll(() => button("초안으로 돌아가기").element()).toBeInTheDocument();
	await dialog().getByRole("button", { name: "취소" }).click();
	const notFound = await fail("NOT_FOUND");
	// REV-ADM-12.2
	await expect.poll(() => notFound.element()).toMatchTextContent("찾을 수 없어요");
	await dialog().getByRole("button", { name: "취소" }).click();
	const badRequest = await fail("BAD_REQUEST");
	// REV-ADM-12.2
	await expect.poll(() => badRequest.element()).toMatchTextContent("복원할 수 없어요");
	// REV-ADM-12.3
	expect(replaceEntry.mock.settledResults.map(({ type }) => type)).toEqual(["rejected", "rejected", "rejected"]);
	// REV-ADM-12.3
	expect(onClose).not.toHaveBeenCalled();
});

test("REV-ADM-13 이력 상세를 불러오지 못하면 문서 도화지에 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다", async () => {
	const revisions = fakeRevisions([revision(1)]);
	revisions.get.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	openHistory(revisions);
	// REV-ADM-13.1
	await expect.poll(() => page.getByRole("alert").element()).toMatchTextContent("이 이력을 불러오지 못했어요");
	// REV-ADM-13.1
	await expect.poll(() => button("다시 시도").element()).toBeVisible();
	// REV-ADM-13.2
	await expect.poll(() => button(RESTORE).element()).toBeDisabled();
	await button("다시 시도").click();
	// REV-ADM-13.3
	await expect.poll(() => page.getByRole("heading", { level: 1 }).element()).toMatchTextContent("제목 1");
});

test("REV-ADM-14 복원이 진행 중일 때는 복원과 삭제 버튼을 비활성화해 중복 실행을 막는다", async () => {
	const revisions = fakeRevisions([revision(1)]);
	const response = held<Awaited<ReturnType<typeof revisions.restore>>>();
	revisions.restore.mockReturnValue(response.promise);
	const { onClose } = openHistory(revisions);
	const confirm = (await (await confirmButton(RESTORE, "복원")).findElement()) as HTMLButtonElement;
	confirm.click();
	confirm.click();
	// REV-ADM-14.1
	await expect.poll(() => button(RESTORE).element()).toBeDisabled();
	// REV-ADM-14.1
	await expect.poll(() => button(REMOVE).element()).toBeDisabled();
	response.resolve({ entry: revisions.restored, warnings: [] });
	await vi.waitUntil(() => onClose.mock.calls.length > 0);
	// REV-ADM-14.2
	expect(revisions.restore).toHaveBeenCalledOnce();
});

test("REV-ADM-20 미저장 변경이나 발행되지 않은 작업본이 있으면 복원 확인 창에서 덮어쓰기 안내를 미리 보여 준다", async () => {
	openHistory(fakeRevisions([revision(1)]), editorContext({ entry: entry({ locales: { ko: "changed" } }) }));
	// REV-ADM-20.1
	await expect.poll(() => button(RESTORE).element()).toBeEnabled();
	// REV-ADM-20.1
	expect(document.querySelectorAll("[role=alert], [role=status], output")).toHaveLength(0);
	await button(RESTORE).click();
	// REV-ADM-20.1
	await expect.poll(() => dialog().element()).toMatchTextContent("발행하지 않은 현재 작업본을 덮어써요");
});

test("REV-ADM-21 복원 시험 실행이 실패하면 문서 내용은 그대로 보여 주고 복원을 막으며 오류를 안내한다", async () => {
	const conflicted = fakeRevisions([revision(1)]);
	conflicted.check.mockRejectedValue(failure("CONFLICT"));
	const { close } = openHistory(conflicted);
	// REV-ADM-21.2
	await expect.poll(() => page.getByRole("alert").element()).toMatchTextContent("글을 다시 열어 확인해 주세요");
	// REV-ADM-21.2
	await expect.poll(() => button(RESTORE).element()).toBeDisabled();
	close();

	const refused = fakeRevisions([revision(1)]);
	refused.check.mockRejectedValue(failure("BAD_REQUEST"));
	openHistory(refused);
	// REV-ADM-21.2
	await expect.poll(() => page.getByRole("alert").getByRole("button", { name: "다시 시도" }).element()).toBeVisible();
	// REV-ADM-21.2
	await expect.poll(() => page.getByRole("button", { name: RESTORE }).element()).toBeDisabled();
	const shown = [
		page.getByRole("heading", { level: 1 }),
		page.getByRole("definition"),
		page.getByRole("paragraph").last(),
	];
	// REV-ADM-21.1
	expect(shown.map((part) => part.element().querySelector("ins")?.textContent.trim())).toEqual(["1", "slug-1", "1"]);
});

test("REV-ADM-22 이력 삭제가 실패하면 이력 모드를 유지한 채 오류를 안내하고 진행 중 중복 실행을 막는다", async () => {
	const revisions = fakeRevisions([revision(1)]);
	const response = held<void>();
	revisions.delete.mockReturnValue(response.promise);
	const { onClose } = openHistory(revisions);
	const confirm = (await (await confirmButton(REMOVE, "삭제")).findElement()) as HTMLButtonElement;
	confirm.click();
	confirm.click();
	// REV-ADM-22.1
	await expect.poll(() => button("삭제").element()).toBeDisabled();
	// REV-ADM-22.1
	await expect.poll(() => button(REMOVE).element()).toBeDisabled();
	confirm.click();
	response.reject(failure("NOT_FOUND"));
	// REV-ADM-22.2
	await expect.poll(() => dialog().getByRole("alert").element()).toMatchTextContent("찾을 수 없어요");
	// REV-ADM-22.1
	expect(revisions.delete).toHaveBeenCalledOnce();
	// REV-ADM-22.2
	expect(onClose).not.toHaveBeenCalled();
});

test("REV-ADM-23 다른 글이나 다른 언어로 옮기면 이전 글의 선택을 지우고 새 글의 최신 이력을 불러온다", async () => {
	const { move } = openHistory(
		fakeRevisions([
			revision(1),
			revision(2),
			revision(3, { locale: "en", slug: "en-old" }),
			revision(4, { locale: "en", slug: "en-slug" }),
			revision(5, { entry_id: "e2", slug: "e2-slug" }),
		]),
	);
	await row(1).click();
	move(editorContext({ locale: "en" }));
	const selected = page.getByRole("button", { name: /v\d+ · e/ }).first();
	// REV-ADM-23.1
	await expect.poll(() => selected.element()).toMatchTextContent("en-slug");
	// REV-ADM-23.1
	await expect.poll(() => selected.element()).toHaveAttribute("aria-current", "true");
	// REV-ADM-23.1
	await expect.poll(() => page.getByRole("heading", { level: 1 }).element()).toMatchTextContent("제목 4");
	move(editorContext({ entryId: "e2", entry: entry({ id: "e2" }) }));
	// REV-ADM-23.2
	await expect.poll(() => selected.element()).toMatchTextContent("e2-slug");
	// REV-ADM-23.2
	await expect.poll(() => selected.element()).toHaveAttribute("aria-current", "true");
	move(editorContext());
	// REV-ADM-23.2
	await expect.poll(() => row(2).element()).toHaveAttribute("aria-current", "true");
});
