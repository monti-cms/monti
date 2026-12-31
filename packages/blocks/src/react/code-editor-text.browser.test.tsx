import type { Block } from "@monti-cms/core";
import type { RenderComponentProps } from "@monti-cms/render";
import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { z } from "zod";
import { codeAs, paragraph, text } from "../__test__/docs";
import { CODE_SITE, openPost, openPublished, type Site, selectText, typeOver } from "./__test__/admin";
import { styleOf } from "./__test__/blog";
import { allIn, field, headOf, undo, useTool } from "./__test__/code-editor";

// 공개 `<MontiAdmin />`에 연결한 코드 블록 편집기: 글자 툴팁 · 글자 접기 · 정규식 규칙.

const HTML = "<img src=x onerror=alert(1)>";
const rulesOf = (block: Block | undefined) => block?.attrs?.rules;
const press = (name: string | RegExp) => page.getByRole("button", { name }).click();
const flip = (name: string) => page.getByRole("switch", { name }).click();
const status = () => page.getByRole("dialog").getByRole("status").query()?.textContent;
const alertText = () => page.getByRole("dialog").getByRole("alert").query()?.textContent ?? null;
const pickEffect = async (name: string) => {
	await page.getByRole("combobox", { name: "효과" }).click();
	await page.getByRole("option", { name }).click();
};

test("BLK-CMR-1 코드 안에서 허용 서식과 툴팁·글자 접기를 걸고 지워 저장하며 문단 서식 막대에서는 코드 전용 마크가 숨겨진다", async () => {
	const { save } = await openPost(
		[paragraph(text("문단")), codeAs("code", {}, text("run(options);\nqueue.push();\nend();"))],
		undefined,
		CODE_SITE,
	);
	const formats = page.getByRole("toolbar", { name: "글자 서식" });
	selectText("문단");
	await expect.element(formats).toBeVisible();
	const names = [...formats.element().querySelectorAll("button")].map((each) => each.ariaLabel);
	// BLK-CMR-1.1
	expect([names.includes("굵게"), names.includes("코드 툴팁"), names.includes("글자 접기")]).toEqual([
		true,
		false,
		false,
	]);

	selectText("options");
	await formats.getByRole("button", { name: "굵게" }).click();
	await useTool("code", "툴팁");
	await field("툴팁 글").fill("옵션 설명");
	await userEvent.keyboard("{Enter}");
	selectText("queue");
	await useTool("code", "글자 접기");
	await useTool("code", "처음부터 펼치기");
	const [, first] = await save();
	const tip = { type: "codeTip", text: "옵션 설명" };
	const queue = [text("queue", { type: "codeFold", open: true }), text(".push();\nend();")];
	// BLK-CMR-1.1
	expect(first?.content).toEqual([
		text("run("),
		{ ...text("options"), marks: expect.arrayContaining([{ type: "bold" }, tip]) },
		text(");\n"),
		...queue,
	]);
	const lookOf = (type: string, ...names: string[]) =>
		styleOf(allIn("code", `[data-monti-mark="${type}"]`)[0], ...names);
	// BLK-CMR-1.1
	expect([
		lookOf("codeTip", "text-decoration-line", "text-decoration-style"),
		lookOf("codeFold", "outline-style"),
	]).toEqual([["underline", "dotted"], ["dashed"]]);

	selectText("options");
	await useTool("code", "툴팁");
	await field("툴팁 글").fill("");
	await userEvent.keyboard("{Enter}");
	const [, second] = await save();
	// BLK-CMR-1.2
	expect(second?.content).toEqual([text("run("), text("options", { type: "bold" }), text(");\n"), ...queue]);
});

const SOURCE = "// [!code ++]\nconst a = className;\nconst b = className;";
/** 사이트가 더한, 글에도 코드에도 거는 마크. */
const badge = { type: "badge", attrs: z.object({ tone: z.string() }) };
const BADGE_SITE = {
	...CODE_SITE,
	marks: [...(CODE_SITE.marks ?? []), badge],
	components: {
		...CODE_SITE.components,
		badge: ({ attrs, children }: RenderComponentProps) => <b data-badge={attrs.tone}>{children}</b>,
	},
	editorMarks: { ...CODE_SITE.editorMarks, badge: { label: "배지", scope: "both" } },
} satisfies Site;

test("BLK-CMR-2 정규식 규칙 카드에서 선택한 글자로 기본 효과 글자 접기 새 규칙을 추가하고 기존 사이트 마크와 리터럴 주석을 보존한 채 저장한다", async () => {
	const content = [
		text("// [!code ++]\n"),
		text("const", { type: "badge", tone: "new" }),
		text(" a = className;\nconst b = className;"),
	];
	const draft = [codeAs("code", {}, ...content)];
	const { save } = await openPost(draft, draft, BADGE_SITE);
	const look = () => [
		allIn("code", '[data-slot="code-editor-text"] [data-badge=new]').map((each) => each.textContent),
		allIn("code", '[data-slot="code-editor-text"]')[0]?.textContent,
	];
	const kept = [["const"], SOURCE];
	// BLK-CMR-2.2
	await expect.poll(look).toEqual(kept);
	selectText("className");
	await useTool("code", "정규식 규칙");
	await press("규칙 추가");
	// BLK-CMR-2.1
	await expect
		.poll(() => [
			(field("찾을 글자").element() as HTMLInputElement).value,
			page.getByRole("combobox", { name: "효과" }).element().querySelector("[data-slot]")?.textContent,
			status(),
		])
		.toEqual(["className", "글자 접기", "2곳에 적용"]);
	await flip("처음부터 펼치기");
	const [block] = await save();
	const rule = { scope: "document", name: "codeFold", pattern: "className", flags: "", attrs: { open: true } };
	// BLK-CMR-2.2
	expect([block?.attrs, block?.content, look()]).toEqual([{ language: "ts", rules: [rule] }, content, kept]);
	await openPublished();
	// BLK-CMR-2.2
	await expect.poll(look).toEqual(kept);
});

test("BLK-CMR-3 정규식 규칙 카드에서 기존 규칙의 효과·한 줄 범위·플래그를 수정해 저장한다", async () => {
	const rules = [{ scope: "document", name: "codeFold", pattern: "foo", flags: "" }];
	const { save } = await openPost(
		[codeAs("code", { rules }, text("const a = foo;\nconst b = FOO;"))],
		undefined,
		CODE_SITE,
	);
	await useTool("code", "정규식 규칙");
	await press(/\/foo\/.*글자 접기 · 1곳/);
	await pickEffect("툴팁");
	await field("툴팁 글").fill("변수 설명");
	await press(/\(i\)/);
	await page.getByRole("radio", { name: "한 줄" }).click();
	await field("줄 번호").fill("2");
	// BLK-CMR-3.1
	await expect.poll(status).toBe("1곳에 적용");
	const [block] = await save();
	// BLK-CMR-3.1
	expect(rulesOf(block)).toEqual([
		{ scope: "line", line: 1, name: "codeTip", pattern: "foo", flags: "i", attrs: { text: "변수 설명" } },
	]);
});

test("BLK-CMR-4 정규식 규칙 카드에서 규칙을 지워 저장하고 1회 되돌리기로 복구한다", async () => {
	const rules = [{ scope: "document", name: "codeTip", pattern: "foo", flags: "", attrs: { text: "설명" } }];
	const { save } = await openPost([codeAs("code", { rules }, text("foo();"))], undefined, CODE_SITE);
	await useTool("code", "정규식 규칙");
	await press(/\/foo\//);
	await press("규칙 지우기");
	const [bare] = await save();
	// BLK-CMR-4.1
	expect(rulesOf(bare)).toEqual([]);
	await undo();
	const [restored] = await save();
	// BLK-CMR-4.1
	expect(rulesOf(restored)).toEqual(rules);
});

test("BLK-CMR-5 정규식 규칙 카드가 빈 패턴·문법 오류·ReDoS 위험 패턴·빈 툴팁을 오류 안내와 함께 차단한다", async () => {
	const { save } = await openPost(
		[codeAs("code", {}, text("const a = 1;")), paragraph(text("문단"))],
		undefined,
		CODE_SITE,
	);
	await useTool("code", "정규식 규칙");
	await press("규칙 추가");
	await pickEffect("툴팁");
	const pattern = field("찾을 글자");
	for (const [value, message] of [
		["", "찾을 글자를 적어 주세요"],
		["(", "정규식 문법이 맞지 않아요"],
		["(a+)+b", "코드가 멈출 수 있는 정규식이에요"],
	] as const) {
		await pattern.fill(value);
		await userEvent.keyboard("{Enter}");
		// BLK-CMR-5.1
		await expect.poll(alertText).toBe(message);
	}
	await pattern.fill("const");
	await field("툴팁 글").fill("   ");
	await userEvent.keyboard("{Enter}");
	// BLK-CMR-5.1
	await expect.poll(alertText).toBe("툴팁 글을 적어 주세요");
	await userEvent.keyboard("{Escape}");
	selectText("문단");
	await userEvent.keyboard("다른 문단");
	const [block] = await save();
	// BLK-CMR-5.1
	expect(rulesOf(block)).toBeUndefined();
});

test("BLK-CMR-6 파일명과 코드 툴팁에 HTML 문자열이 들어 있어도 태그가 실행되지 않고 평문으로만 표시된다", async () => {
	const { save } = await openPost([codeAs("code", {}, text("run();"))], undefined, CODE_SITE);
	await useTool("code", "파일 이름");
	await typeOver(field("파일 이름"), HTML);
	await userEvent.keyboard("{Enter}");
	selectText("run");
	await useTool("code", "툴팁");
	await typeOver(field("툴팁 글"), HTML);
	await userEvent.keyboard("{Enter}");
	const [block] = await save();
	selectText("run");
	await useTool("code", "툴팁");
	// BLK-CMR-6.1
	await expect
		.poll(() => [headOf("code"), (field("툴팁 글").query() as HTMLInputElement | null)?.value])
		.toEqual([`TypeScript\n${HTML}`, HTML]);
	// BLK-CMR-6.1
	expect([block?.attrs?.title, block?.content, document.querySelectorAll('img[src="x"]').length]).toEqual([
		HTML,
		[text("run", { type: "codeTip", text: HTML }), text("();")],
		0,
	]);
});
