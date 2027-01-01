import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createMemoryClient } from "../../../../admin/src/shared/api/memory-client.ts";
import { stored } from "../../../dev/memory-store.ts";
import { createInboxAdminPlugin } from "../index.ts";
import {
	button,
	card,
	dropFile,
	failure,
	fakeInbox,
	heldFailure,
	omnibar,
	openInbox,
	pickTags,
	sampleFile,
	shown,
	spyOn,
	typedIn,
} from "./__test__/harness.tsx";

// Keep식 확장 캡처 카드로 메모 · 링크 · 파일을 남긴다.

async function openComposer() {
	await omnibar().click();
	await button("닫기").hover();
}

it("INB-ADM-7 확장 캡처 카드에 메모와 태그를 적고 닫으면 문단 조각으로 자동 저장되고 목록에 보인다", async () => {
	const inbox = fakeInbox([stored({ title: "지난 조각", status: "archived", tags: ["설계"] })]);
	const { invalidate } = openInbox(inbox);
	await openComposer();
	await omnibar().fill("새 아이디어 메모");
	await button("태그 추가").click();
	await pickTags("설계", "새 태그");
	await userEvent.keyboard("{Escape}");
	await button("닫기").click();
	// INB-ADM-7.1
	await expect
		.poll(() => inbox.create.mock.calls.map(([input]) => input))
		.toStrictEqual([
			{
				body: {
					blocks: [
						{ id: expect.any(String), type: "paragraph", content: [{ type: "text", text: "새 아이디어 메모" }] },
					],
				},
				tags: ["설계", "새 태그"],
			},
		]);
	// INB-ADM-7.2
	await expect.poll(() => button("닫기").query()).toBeNull();
	// INB-ADM-7.2
	expect(invalidate).toHaveBeenCalledWith("inbox");
	// INB-ADM-7.2
	await expect.poll(() => shown(card("새 아이디어 메모"))).toBe(true);

	await openComposer();
	await omnibar().fill("단축키 메모");
	await button("태그 추가").click();
	await page.getByRole("combobox", { name: "태그", exact: true }).fill("적던 태그");
	await userEvent.keyboard("{ControlOrMeta>}{Enter}{/ControlOrMeta}");
	// INB-ADM-7.3
	await expect.poll(() => inbox.create.mock.calls[1]?.[0].tags).toEqual(["적던 태그"]);
});

/** 주소를 그대로 적은 링크 문단. */
const linkParagraph = (url: string) => ({
	id: expect.any(String),
	type: "paragraph",
	content: [{ type: "text", text: url, marks: [{ type: "link", href: url }] }],
});

it("INB-ADM-8 주소를 적으면 미리보기와 함께, 미리보기를 못 읽으면 주소만 저장하고 본문에도 주소를 링크로 남긴다", async () => {
	const link = {
		url: "https://inkandswitch.com/local-first",
		title: "로컬 퍼스트",
		description: "요약",
		image: null,
		site_name: "inkandswitch.com",
	};
	const inbox = fakeInbox([]);
	const moved = { ...link, url: "https://inkandswitch.com/moved" };
	inbox.fetchLink.mockImplementation(async ({ url }) => {
		if (url === "https://short.example/a") return moved;
		if (url !== link.url) throw failure("BAD_REQUEST");
		return link;
	});
	openInbox(inbox);
	await openComposer();
	await omnibar().fill(link.url);
	// INB-ADM-8.1
	await expect.poll(() => shown(page.getByText("로컬 퍼스트"))).toBe(true);
	// INB-ADM-8.1
	await expect.poll(() => shown(page.getByText("inkandswitch.com", { exact: true }))).toBe(true);
	await button("닫기").click();
	// INB-ADM-8.1
	await expect
		.poll(() => inbox.create.mock.calls.map(([input]) => input))
		.toStrictEqual([{ link, body: { blocks: [linkParagraph(link.url)] } }]);

	await openComposer();
	await omnibar().fill("https://closed.example/post");
	await page.getByText("미리보기가 없어요").hover();
	await button("닫기").click();
	// INB-ADM-8.2
	await expect
		.poll(() => inbox.create.mock.calls[1]?.[0])
		.toStrictEqual({
			link: { url: "https://closed.example/post" },
			body: { blocks: [linkParagraph("https://closed.example/post")] },
		});

	const memo = (text: string) => ({ id: expect.any(String), type: "paragraph", content: [{ type: "text", text }] });
	await openComposer();
	await omnibar().fill("앞 메모\nhttps://short.example/a\n뒷 메모");
	await page.getByRole("status").getByText("로컬 퍼스트").hover();
	await button("닫기").click();
	// INB-ADM-8.3
	await expect
		.poll(() => inbox.create.mock.calls[2]?.[0])
		.toStrictEqual({ link: moved, body: { blocks: [memo("앞 메모"), linkParagraph(moved.url), memo("뒷 메모")] } });
});

it("INB-ADM-9 파일을 정한 미디어 폴더에 올리고 종류에 맞는 조각을 만든다", async () => {
	const client = createMemoryClient();
	const create = client.folders.create;
	const list = spyOn(client, "folders", "list");
	// 다른 곳에서 먼저 만든 폴더라, 만들기는 거절되지만 다시 읽으면 있다.
	const made = spyOn(client, "folders", "create", async () => {
		await create({ scope: "media", name: "scraps", parent_id: null });
		throw failure("CONFLICT");
	});
	const inbox = fakeInbox([]);
	const { uploadMedia } = openInbox(inbox, { client, plugin: createInboxAdminPlugin({ mediaFolder: "scraps" }) });
	const pick = async (file: File) => {
		// 저장소가 있는지 읽어야 단추가 켜진다. 켜질 때까지 기다린다.
		await button("파일 올리기").hover();
		await userEvent.upload(document.querySelector("input[type=file]") as HTMLInputElement, file);
	};
	await pick(sampleFile("shot.png", "image/png"));
	await page.getByRole("article").hover();
	await pick(sampleFile("paper.pdf", "application/pdf"));
	// INB-ADM-9.2
	await expect
		.poll(() => inbox.create.mock.calls.map(([input]) => input))
		.toStrictEqual([
			{ body: { blocks: [{ id: expect.any(String), type: "image", attrs: { mediaId: "media-shot.png" } }] } },
			{ body: { blocks: [{ id: expect.any(String), type: "file", attrs: { mediaId: "media-paper.pdf" } }] } },
		]);

	// INB-ADM-9.1
	expect(list.mock.calls[0]?.[0]).toEqual({ scope: "media" });
	// INB-ADM-9.1
	expect(made.mock.calls.map(([input]) => input)).toEqual([{ scope: "media", name: "scraps", parent_id: null }]);
	const scraps = (await client.folders.list({ scope: "media" })).find(({ name }) => name === "scraps");
	// INB-ADM-9.1
	expect(uploadMedia.mock.calls.map(([file, options]) => [file.name, options])).toEqual([
		["shot.png", { folderId: scraps?.id }],
		["paper.pdf", { folderId: scraps?.id }],
	]);
});

it("INB-ADM-10 저장소가 없는 사이트에서는 파일을 받지 않고 까닭을 알린다", async () => {
	const inbox = fakeInbox([]);
	const { uploadMedia } = openInbox(inbox, { client: createMemoryClient({ storage: false }) });
	// INB-ADM-10.1
	await expect.poll(() => button("파일 올리기").query()?.matches(":disabled")).toBe(true);
	// INB-ADM-10.1
	await expect.poll(() => button("파일 올리기").query()?.ariaDescription).toBe("파일 저장소가 없어요");

	dropFile(page.getByRole("region", { name: "인박스" }).element(), sampleFile("shot.png", "image/png"));
	// 놓은 파일을 올렸다면 먼저 시작했을 저장까지 끝낸 뒤에 센다.
	await openComposer();
	await omnibar().fill("뒤이은 메모");
	await button("닫기").click();
	await card("뒤이은 메모").hover();
	// INB-ADM-10.2
	expect(uploadMedia).not.toHaveBeenCalled();
	// INB-ADM-10.2
	expect(inbox.create).toHaveBeenCalledOnce();
});

it("INB-ADM-11 빈 입력 · 조합 중 Escape · 두 번 누름은 저장하지 않고 실패하면 적은 것을 남긴다", async () => {
	const inbox = fakeInbox([]);
	const held = heldFailure("INTERNAL_ERROR");
	inbox.create.mockImplementationOnce(held.answer);
	openInbox(inbox);
	await openComposer();
	await omnibar().fill("   ");
	await button("닫기").click();
	// INB-ADM-11.1
	await expect.poll(() => button("닫기").query()).toBeNull();
	// INB-ADM-11.1
	expect(inbox.create).not.toHaveBeenCalled();

	await openComposer();
	await omnibar().fill("조합 중인 글");
	omnibar()
		.element()
		.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true }));
	// INB-ADM-11.1
	expect(inbox.create).not.toHaveBeenCalled();

	const closeBtn = button("닫기").element() as HTMLButtonElement;
	closeBtn.click();
	closeBtn.click();
	held.fail();
	// INB-ADM-11.2
	await expect.poll(() => shown(page.getByText("저장하지 못했어요"))).toBe(true);
	// INB-ADM-11.2
	expect(inbox.create).toHaveBeenCalledOnce();
	// INB-ADM-11.2
	await expect.poll(() => typedIn(omnibar())).toBe("조합 중인 글");
});

/**
 * 초점이 있는 요소나 그 바깥이 `aria-hidden`이 되는 때를 모은다. Chromium이 `Blocked aria-hidden on an element because its descendant
 * retained focus`를 남기는 바로 그 상태다(경고 자체는 접근성 트리를 켠 브라우저의 콘솔에만 나가 시험이 읽지 못한다).
 */
function watchHiddenFocus() {
	const hidden: string[] = [];
	const observer = new MutationObserver((changes) => {
		for (const { target } of changes) {
			if (!(target instanceof Element) || target.getAttribute("aria-hidden") !== "true") continue;
			if (target.contains(document.activeElement)) hidden.push(target.outerHTML);
		}
	});
	observer.observe(document.body, { subtree: true, attributeFilter: ["aria-hidden"] });
	onTestFinished(() => observer.disconnect());
	return hidden;
}

it("INB-ADM-51 태그 목록을 연 채 단축키로 저장해도 화면 낭독기가 초점을 잃지 않는다", async () => {
	const hidden = watchHiddenFocus();
	const inbox = fakeInbox([]);
	const create = inbox.create.getMockImplementation();
	if (!create) throw new Error("만드는 작업이 없다");
	const gate = Promise.withResolvers<void>();
	inbox.create.mockImplementationOnce(async (input) => {
		await gate.promise;
		return create(input);
	});
	openInbox(inbox);
	await openComposer();
	await omnibar().fill("단축키 메모");
	await button("태그 추가").click();
	await userEvent.keyboard("적던 태그");
	await page.getByRole("option", { name: '"적던 태그" 새로 만들기' }).hover();
	await userEvent.keyboard("{ControlOrMeta>}{Enter}{/ControlOrMeta}");
	// INB-ADM-51.1
	await expect.poll(() => inbox.create.mock.calls[0]?.[0].tags).toEqual(["적던 태그"]);
	// 칸이 잠긴 채 답을 기다리는 동안도 지켜본다.
	await new Promise((resolve) => setTimeout(resolve, 200));
	gate.resolve();
	// INB-ADM-51.1
	await expect.poll(() => button("닫기").query()).toBeNull();
	// INB-ADM-51.2
	expect(hidden).toEqual([]);
});
