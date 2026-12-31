import { createCodeEditor } from "@monti-cms/blocks/admin";
import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { codeAs, effect, paragraph, text } from "../__test__/docs";
import { button, openPost, SITE } from "./__test__/admin";
import { numberAt } from "./__test__/code-editor";
import { choose, isInView, openRefCard, pressCard, publishDialog, readCard, refState } from "./__test__/code-links";

// 공개 `<MontiAdmin />`에서 끊긴 코드 연결을 알리고 발행하기 전에 묻는다.

const BROKEN = "끊긴 코드 연결";
const ref = (block: string) => ({ type: "codeRef", block, anchor: "c1" });
const code = (id: string) =>
	codeAs(id, { lineNumbers: true, lines: [effect("anchor", 1, 2, { id: "c1" })] }, text("alpha\nbravo"));
const spacer = () => Array.from({ length: 40 }, () => paragraph(text("빈 줄")));
const inDialog = (name: string) =>
	page
		.elementLocator(publishDialog() as HTMLElement)
		.getByRole("button", { name })
		.click();
const statusOf = () => document.querySelector('[data-slot="status-dot"], [data-status]')?.parentElement?.textContent;

test("BLK-PUB-1 끊긴 코드 연결이 연속 런 단위로 확인할 일에 집계되고 발행 전 확인 대화창의 돌아가서 확인이 발행을 막고 블록으로 이동한다", async () => {
	const { publishes } = await openPost([
		...spacer(),
		paragraph(
			text("앞", ref("none")),
			text("뒤", ref("none"), { type: "bold" }),
			text(" 사이 "),
			text("다른", ref("none")),
		),
		...spacer(),
	]);
	const target = () => document.querySelector('.ProseMirror [data-code-ref="broken"]');
	const toTop = () => document.querySelector(".ProseMirror p")?.scrollIntoView();
	await page.getByRole("button", { name: /^확인할 일/ }).click();
	const items = page.getByRole("region", { name: "확인할 일" }).getByText(BROKEN);
	// BLK-PUB-1.1
	expect([items.elements().length, isInView(target())]).toEqual([2, false]);
	await items.first().click();
	// BLK-PUB-1.1
	await expect.poll(() => isInView(target())).toBe(true);

	toTop();
	await vi.waitUntil(() => !isInView(target()));
	await button("발행하기").click();
	// BLK-PUB-1.2
	await expect.poll(() => publishDialog()?.textContent).toContain(`${BROKEN} 2건`);
	await inDialog("돌아가서 확인");
	// BLK-PUB-1.2
	await expect.poll(() => [publishDialog(), isInView(target())]).toEqual([null, true]);
	// BLK-PUB-1.2
	expect([publishes, statusOf()]).toEqual([[], "초안"]);
});

test("BLK-PUB-2 발행 전 확인 대화창에서 그대로 발행을 선택하면 발행이 완료된다", async () => {
	const { publishes } = await openPost([paragraph(text("끊긴", ref("none")))]);
	await button("발행하기").click();
	await vi.waitUntil(publishDialog);
	await inDialog("그대로 발행");
	// BLK-PUB-2.1
	await expect.poll(() => [publishes.length, statusOf()?.startsWith("발행됨")]).toEqual([1, true]);
});

test("BLK-PUB-3 끊긴 코드 연결을 모두 해제한 뒤 발행하면 확인 대화창 없이 즉시 발행된다", async () => {
	const { publishes } = await openPost(
		[paragraph(text("끊긴", ref("none")), text(" 글"))],
		[paragraph(text("발행한 글"))],
	);
	await pressCard("끊긴", "연결 해제");
	await button("변경 발행").click();
	// BLK-PUB-3.1
	await expect.poll(() => [publishes.length, publishDialog()]).toEqual([1, null]);
});

test("BLK-PUB-4 번역 글의 유효 `blockLinks` 연결은 오경고 없이 즉시 발행된다", async () => {
	const { publishes } = await openPost([paragraph(text("원문 줄", ref("ko"))), code("tr")], undefined, SITE, {
		source: [code("ko")],
		links: { ko: "tr" },
	});
	await vi.waitUntil(() => page.getByRole("complementary", { name: "원문" }).query());
	const issues = page.getByRole("button", { name: /^확인할 일/ });
	if (issues.query()) await issues.click();
	// BLK-PUB-4.1
	expect([refState("원문 줄"), document.body.textContent?.includes(BROKEN)]).toEqual(["valid", false]);
	await button("발행하기").click();
	// BLK-PUB-4.1
	await expect.poll(() => [publishes.length, publishDialog()]).toEqual([1, null]);
});

test("BLK-PUB-5 `createCodeEditor({ tools: { links: false } })` 설정은 줄 메뉴·서식 막대·카드 다시 연결에서 코드 링크 생성을 모두 숨긴다", async () => {
	const site = { ...SITE, codeEditor: createCodeEditor({ tools: { links: false } }) };
	await openPost([paragraph(text("연결", ref("code")), text(" 다른 글")), code("code")], undefined, site);
	await numberAt("code", 1).click();
	await vi.waitUntil(() => document.querySelector('[role="dialog"][aria-label="1번째 줄 효과"]'));
	// BLK-PUB-5.1
	expect(page.getByText("본문 글자와 연결").elements()).toEqual([]);
	await choose("다른");
	// BLK-PUB-5.1
	expect([button("글자 색").elements().length, button("코드 연결").elements()]).toEqual([1, []]);
	// BLK-PUB-5.1
	expect(readCard(await openRefCard("연결"))).toEqual(["TypeScript · 2번째 줄", ["코드로 이동", "연결 해제"]]);
});
