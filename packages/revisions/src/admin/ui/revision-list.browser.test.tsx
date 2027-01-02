import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import {
	button,
	editorContext,
	entry,
	failure,
	fakeRevisions,
	openHistory,
	revision,
	row,
} from "./__test__/harness.tsx";

const versions = (count: number) => Array.from({ length: count }, (_, index) => revision(index + 1));

test("REV-ADM-1 저장된 글의 편집 화면 상태 줄 단추에 발행 이력 개수가 배지로 표시된다", async () => {
	const three = openHistory(fakeRevisions(versions(3)));
	// REV-ADM-1.1
	await expect.poll(() => three.badge.value).toBe(3);
	const none = openHistory(fakeRevisions([]));
	await page.getByText("아직 발행 이력이 없어요").findElement();
	// REV-ADM-1.2
	expect(none.badge.value).toBeUndefined();
});

test("REV-ADM-2 전체 화면 이력 모드를 열면 오른쪽 패널에 발행 이력이 최신순으로 표시되고 목록 끝에 가까워지면 다음 묶음을 이어 불러온다", async () => {
	const revisions = fakeRevisions(versions(25));
	openHistory(revisions);
	// REV-ADM-2.2
	await expect.poll(() => row(25).element()).toHaveAttribute("aria-current", "true");
	// REV-ADM-2.2
	await expect.poll(() => row(25).element()).toMatchTextContent(/slug-25최신$/);
	// REV-ADM-2.1
	expect(revisions.list.mock.calls[0]?.[0]).toEqual({
		entry_id: "e1",
		locale: "ko",
		order: "desc",
		limit: 20,
		offset: 0,
	});
	row(6).element().scrollIntoView();
	// REV-ADM-2.3
	await expect.poll(() => row(1).element()).toBeInTheDocument();
	// REV-ADM-2.3
	expect(revisions.list.mock.calls.map(([input]) => input.offset)).toEqual([0, 20]);
	// REV-ADM-2.3
	expect(page.getByRole("button", { name: /v\d+ · slug-/ }).elements()).toHaveLength(25);
});

test("REV-ADM-3 발행 이력이 없는 글에서는 빈 상태 안내가 표시된다", async () => {
	openHistory(fakeRevisions([]));
	// REV-ADM-3.1
	await expect.poll(() => page.getByText("아직 발행 이력이 없어요").element()).toBeVisible();
	// REV-ADM-3.2
	await expect.poll(() => page.getByText("글을 발행할 때마다 자동으로 기록돼요.").element()).toBeVisible();
});

test("REV-ADM-4 이력 목록을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다", async () => {
	const revisions = fakeRevisions(versions(1));
	revisions.list.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	openHistory(revisions);
	// REV-ADM-4.1
	await expect.poll(() => page.getByRole("alert").element()).toMatchTextContent("이력을 불러오지 못했어요");
	// REV-ADM-4.2
	await expect.poll(() => button("다시 시도").element()).toBeVisible();
	await button("다시 시도").click();
	// REV-ADM-4.3
	await expect.poll(() => row(1).element()).toBeVisible();
});

test("REV-ADM-5 글을 새로 발행한 직후 이력이 조금 늦게 기록되어도 목록과 배지가 자동으로 갱신된다", async () => {
	const revisions = fakeRevisions(versions(2));
	const before = { items: [revision(1)], total: 1 };
	revisions.list.mockResolvedValueOnce(before).mockResolvedValueOnce(before);
	const { badge, move, queryClient } = openHistory(
		revisions,
		editorContext({ entry: entry({ locales: { ko: "changed" } }) }),
	);
	await row(1).findElement();
	const published = entry({ published_at: "2026-12-27T09:00:00.000Z", version: "v1:1:3", published_version: "v1:1:4" });
	move(editorContext({ entry: published }));
	const top = page.getByRole("button", { name: /v\d+ · slug-/ }).first();
	// REV-ADM-5.1
	await expect.poll(() => top.element(), { timeout: 5000 }).toMatchTextContent(/v2 · slug-2최신$/);
	// REV-ADM-5.2
	expect(badge.value).toBe(2);
	const syncSettled = () =>
		vi.waitFor(
			() => {
				if (queryClient.isFetching({ queryKey: ["revisions-sync"] }) !== 0)
					throw new Error("발행 이력 확인이 진행 중이다");
			},
			{ timeout: 8000 },
		);
	await syncSettled();
	const requests = revisions.list.mock.calls.length;
	// 저장 의미만 바뀌어 비교 세대가 달라진 경우는 실제 새 발행 이력이 아니다.
	move(editorContext({ entry: entry({ ...published, version: "v1:2:3", published_version: "v1:2:4" }) }));
	await vi.waitFor(() => {
		if (
			!revisions.check.mock.calls.some(
				([input]) => (input as { expected_version?: string }).expected_version === "v1:2:3",
			)
		) {
			throw new Error("새 비교 버전의 복원 시험이 아직 시작되지 않았다");
		}
	});
	await syncSettled();
	// REV-ADM-5.1
	expect(revisions.list.mock.calls).toHaveLength(requests);
	// REV-ADM-5.2
	expect(badge.value).toBe(2);
});

test("REV-ADM-6 관리자 표시 언어가 영어이면 이력 목록과 문서 상단 버튼 문구가 영어로 표시된다", async () => {
	openHistory(fakeRevisions(versions(1)), editorContext(), "en");
	// REV-ADM-6.1
	await expect.poll(() => row(1).element()).toMatchTextContent("Latest");
	// REV-ADM-6.2
	await expect.poll(() => button("Restore this version").element()).toBeVisible();
	// REV-ADM-6.3
	await expect.poll(() => button("Delete revision").element()).toBeVisible();
});

test("REV-ADM-25 이력을 다시 읽지 못해도 이전 목록과 선택 문서를 유지한다", async () => {
	const title = "최신 이력을 불러오지 못했어요. 이전 이력을 표시하고 있어요.";
	const results = [];
	const recoveries = [];
	for (const populated of [false, true]) {
		const rows = populated ? [revision(1)] : [];
		const revisions = fakeRevisions(rows);
		const opened = openHistory(revisions);
		const prior = populated ? row(1) : page.getByText("아직 발행 이력이 없어요");
		await prior.findElement();
		if (populated) {
			await row(1).click();
			await page.getByText("원본 보기").click();
			await page.getByRole("heading", { level: 1, name: "제목 1" }).findElement();
		}
		revisions.list.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
		await opened.queryClient.invalidateQueries({ queryKey: ["revisions", "list"] });
		await page.getByText(title).findElement();
		const retry = button("다시 시도");
		await retry.findElement();
		results.push([
			prior.query() !== null,
			!populated || page.getByRole("heading", { level: 1, name: "제목 1" }).query() !== null,
			retry.query() !== null,
		]);
		const before = revisions.list.mock.calls.length;
		const reads = [revisions.get.mock.calls.length, revisions.check.mock.calls.length];
		rows.push(revision(2));
		await retry.click();
		await row(2).findElement();
		await vi.waitUntil(() => page.getByText(title).query() === null);
		recoveries.push([
			revisions.list.mock.calls.length - before,
			row(2).query() !== null,
			page.getByText(title).query() === null,
			!populated || (reads[0] === revisions.get.mock.calls.length && reads[1] === revisions.check.mock.calls.length),
			revisions.restore.mock.calls.length,
			revisions.delete.mock.calls.length,
		]);
		opened.close();
	}
	// REV-ADM-25.1
	expect(results).toEqual([
		[true, true, true],
		[true, true, true],
	]);
	// REV-ADM-25.2
	expect(recoveries).toEqual([
		[1, true, true, true, 0, 0],
		[1, true, true, true, 0, 0],
	]);
});
