import type { Block } from "@monti-cms/core";
import { vi } from "vitest";
import { page } from "vitest/browser";
import { button, selectText } from "./admin";
import { numberAt } from "./code-editor";

// 글과 코드 줄을 잇는 막대와 카드를 누르는 도구.

/** 고르기를 기다리는 동안 판 아래에 뜨는 막대. */
const bar = () => document.querySelector<HTMLElement>('[data-slot="mode-bar"]');
export const barText = () => bar()?.innerText.replace(/\s+/g, " ") ?? null;
export const barGone = () => vi.waitUntil(() => bar() === null);
export async function pressInBar(name: RegExp) {
	const found = await vi.waitUntil(bar);
	await page.elementLocator(found).getByRole("button", { name }).click();
}
/** 누르거나 뗀 뒤의 일이 다 끝나기를 기다린다. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

/** 글자를 골라 서식 막대를 띄운다. 편집기는 제가 고른 자리를 옮긴 직후의 변경을 잠시 듣지 않아 뜰 때까지 다시 고른다. */
export async function choose(word: string) {
	await vi.waitUntil(() => {
		selectText(word);
		return document.querySelector('[role="toolbar"][aria-label="글자 서식"]');
	});
}

/** `word`에서 서식 막대의 `코드 연결`을 눌러, 줄을 고르기를 기다리게 한다. */
export async function startLink(word: string) {
	await choose(word);
	await button("코드 연결").click();
	await vi.waitUntil(() => barText()?.startsWith("연결할 코드 줄을 선택하세요"));
}

/** `word`를 코드 블록 `id`의 `from`번째 줄부터 `to`번째 줄까지에 잇는다. */
export async function linkTo(word: string, id: string, from: number, to = from) {
	await startLink(word);
	if (from === to) await numberAt(id, from).click();
	else await numberAt(id, from).dropTo(numberAt(id, to));
	await barGone();
}

/** 줄 효과 판의 `본문 글자와 연결`을 눌러, 본문 글자를 고르기를 기다리게 한다. */
export async function startFromLine(id: string, line: number) {
	await numberAt(id, line).click();
	await button("본문 글자와 연결").click();
	await vi.waitUntil(() => barText()?.startsWith("연결할 본문 글자를 선택하세요"));
}

/** 고치는 본문에서 `word`가 든 문단과, 그 글자의 화면 자리. */
function placeOf(word: string) {
	const editable = document.querySelector('.ProseMirror[contenteditable="true"]');
	const paragraph = [...(editable?.querySelectorAll("p") ?? [])].find((each) => each.textContent.includes(word));
	if (!paragraph) throw new Error(`본문에 '${word}'이(가) 없다`);
	const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		const at = node.data.indexOf(word);
		if (at === -1) continue;
		const range = document.createRange();
		range.setStart(node, at);
		range.setEnd(node, at + word.length);
		return { paragraph, node, at, box: range.getBoundingClientRect() };
	}
	throw new Error(`'${word}'이(가) 여러 조각으로 나뉘어 있다`);
}

/** `word`를 진짜 마우스로 끌어 고른다. */
export async function dragWord(word: string) {
	const { paragraph, box } = placeOf(word);
	const outer = paragraph.getBoundingClientRect();
	const y = box.top - outer.top + box.height / 2;
	const locator = page.elementLocator(paragraph);
	await locator.dropTo(locator, {
		sourcePosition: { x: box.left - outer.left + 1, y },
		targetPosition: { x: box.right - outer.left, y },
	});
}

/** `word`의 `offset`번째 글자 앞에 커서를 둔다. 편집기가 고른 자리를 다시 그리면 풀리므로 그대로 남을 때까지 다시 둔다. */
export const caretIn = (word: string, offset = 0) =>
	vi.waitUntil(async () => {
		const { paragraph, node, at } = placeOf(word);
		paragraph.closest<HTMLElement>(".ProseMirror")?.focus();
		window.getSelection()?.collapse(node, at + offset);
		document.dispatchEvent(new Event("selectionchange"));
		await settle();
		const { isCollapsed, anchorNode } = window.getSelection() ?? {};
		return isCollapsed && anchorNode?.textContent?.includes(word);
	});

const card = () => document.querySelector<HTMLElement>('[role="toolbar"][aria-label="코드 연결"]');
/** `word`의 코드 연결이 보이게 옮긴 뒤 커서를 두고 카드를 띄운다. */
export async function openRefCard(word: string): Promise<HTMLElement> {
	placeOf(word).paragraph.scrollIntoView({ block: "center" });
	await caretIn(word, 1);
	return vi.waitUntil(card);
}
/** 카드의 글과 버튼 이름들. */
export const readCard = (found: HTMLElement) => [
	found.innerText.trim(),
	[...found.querySelectorAll("button")].map((each) => each.ariaLabel),
];
export async function pressCard(word: string, name: string) {
	await page
		.elementLocator(await openRefCard(word))
		.getByRole("button", { name, exact: true })
		.click();
}

/** 고치는 본문에서 `word`를 감싼 코드 연결의 상태. */
export const refState = (word: string) =>
	placeOf(word).node.parentElement?.closest<HTMLElement>("[data-code-ref]")?.dataset.codeRef ?? null;

/** 문단에서 코드 연결이 걸린 글마다의 글자와 가리키는 곳. */
export const refsOf = (block: Block | undefined) =>
	(block?.content ?? []).flatMap((part) => {
		if (part.type !== "text") return [];
		const mark = part.marks?.find(({ type }) => type === "codeRef");
		return mark ? [[part.text, mark.block, mark.anchor]] : [];
	});

/** 블록 `id`에서 접히지 않은 줄의 번호. */
export const shownLines = (root: ParentNode, id: string) =>
	[...root.querySelectorAll<HTMLElement>(`[data-block-id="${id}"] [data-slot="code-number"]`)].map(({ dataset }) =>
		Number(dataset.line),
	);

/** 블록 `id`에서 고르거나 옮겨 와 강조한 줄 가운데 화면에 보이는 줄의 번호. */
export const litLines = (root: ParentNode, id: string) =>
	[...root.querySelectorAll<HTMLElement>(`[data-block-id="${id}"] [data-slot="code-number"][data-picked]`)]
		.filter(isInView)
		.map(({ dataset }) => Number(dataset.line));

export const isInView = (element: Element | null | undefined): boolean => {
	const { top = -1, bottom = Infinity } = element?.getBoundingClientRect() ?? {};
	return element?.checkVisibility() === true && top >= 0 && bottom <= window.innerHeight;
};

/** 고치는 본문. */
export const draftBody = () => document.querySelector('.ProseMirror[contenteditable="true"]') as HTMLElement;
/** 번역 화면의 왼쪽 원문 칸. */
export const sourceBody = () => page.getByRole("complementary", { name: "원문" }).element() as HTMLElement;

/** 발행 전에 묻는 창. 닫히며 사라지는 중인 창은 세지 않는다. */
export const publishDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]:not([data-closed])');
