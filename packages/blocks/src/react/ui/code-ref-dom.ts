import { nameToken } from "../../code/links";
import type { CodeRefTarget, CodeToken } from "../../code/types";
import { REVEAL } from "./use-reveal";

// 글의 코드 연결이 화면에 그려진 코드 줄을 찾고 다루는 함수들. 이름은 모두 문자열로 견주어 선택자에 넣지 않는다.

export interface CodeRefSource {
	/** 원문 블록의 `id`를 번역본 블록의 `id`로 잇는 표. 문서에 원문 블록이 없을 때만 쓴다. */
	blockLinks?: Readonly<Record<string, string>>;
	/** 문서를 가르는 이름. 같은 이름의 `CodeBlock`에서만 찾는다. */
	scope?: string;
}

/** 연결이 가리키는 코드 줄들. 끊긴 연결이면 비어 있다. */
export function findLines({ block, anchor }: CodeRefTarget, { blockLinks = {}, scope }: CodeRefSource): HTMLElement[] {
	const figures = [...document.querySelectorAll<HTMLElement>("[data-code-block]")].filter(
		({ dataset }) => dataset.codeScope === scope,
	);
	const figureOf = (id: string) => figures.find(({ dataset }) => dataset.codeBlock === id);
	const linked = Object.hasOwn(blockLinks, block) ? figureOf(blockLinks[block]) : undefined;
	const lines = (figureOf(block) ?? linked)?.querySelectorAll<HTMLElement>("[data-anchor]") ?? [];
	return [...lines].filter(({ dataset }) => dataset.anchor?.split(" ").includes(nameToken(anchor)));
}

/** 안의 것을 제 테두리에서 잘라 내는 상자인지. `<html>`과 `<body>`의 것은 화면 전체에 걸린다. */
function isClipping(box: HTMLElement): boolean {
	const { overflowX, overflowY } = getComputedStyle(box);
	const isPage = box === document.documentElement || box === document.body;
	return !isPage && (overflowX !== "visible" || overflowY !== "visible");
}

/** 상자가 안의 것을 보여 주는 자리. 테두리와 스크롤 막대는 빼고 화면 배율(`transform: scale`)에 맞춘다. */
function innerRect(box: HTMLElement): DOMRect {
	const { left, top, width, height } = box.getBoundingClientRect();
	const scaleX = box.offsetWidth > 0 ? width / box.offsetWidth : 1;
	const scaleY = box.offsetHeight > 0 ? height / box.offsetHeight : 1;
	return new DOMRect(
		left + box.clientLeft * scaleX,
		top + box.clientTop * scaleY,
		box.clientWidth * scaleX,
		box.clientHeight * scaleY,
	);
}

/** 줄 하나가 화면과 감싼 스크롤 상자 안에 보이는지. */
function isRectVisible(line: HTMLElement): boolean {
	const { clientWidth, clientHeight } = document.documentElement;
	const boxes = ancestorsOf(line).filter(isClipping).map(innerRect);
	const rects = [line.getBoundingClientRect(), new DOMRect(0, 0, clientWidth, clientHeight), ...boxes];
	const isTall = Math.max(...rects.map(({ top }) => top)) < Math.min(...rects.map(({ bottom }) => bottom));
	return isTall && Math.max(...rects.map(({ left }) => left)) < Math.min(...rects.map(({ right }) => right));
}

/** 대상 줄이 모두 펼쳐져 있고 그중 한 줄이라도 화면 안에 보이는지. 숨긴 패널이나 닫힌 접기 안의 줄이 하나라도 있으면 보이지 않는 것으로 본다. */
export const isOnScreen = (lines: readonly HTMLElement[]): boolean =>
	lines.length > 0 && lines.every((line) => line.checkVisibility()) && lines.some(isRectVisible);

/** 코드 상자마다 마지막으로 강조를 건 소유 표식. 앞선 타이머가 나중 강조를 지우지 못하게 막는다. */
const activeFocus = new WeakMap<HTMLElement, symbol>();

/** 줄들을 강조하고 같은 코드의 나머지 줄을 흐린다. 앞선 강조가 남아 있으면 먼저 비우고, 돌려준 함수가 자기 강조만 되돌린다. */
export function focusLines(lines: readonly HTMLElement[]): () => void {
	const code = lines[0]?.closest("pre") ?? null;
	const owner = Symbol();
	if (code) {
		activeFocus.set(code, owner);
		for (const prev of code.querySelectorAll("[data-focused]")) prev.removeAttribute("data-focused");
		code.toggleAttribute("data-code-focus", true);
	}
	for (const line of lines) line.toggleAttribute("data-focused", true);
	return () => {
		if (code && activeFocus.get(code) !== owner) return;
		if (code) activeFocus.delete(code);
		for (const line of lines) line.removeAttribute("data-focused");
		code?.removeAttribute("data-code-focus");
	};
}

/** 바깥에서부터의 조상들. */
export function ancestorsOf(element: HTMLElement): HTMLElement[] {
	const { parentElement } = element;
	return parentElement ? [...ancestorsOf(parentElement), parentElement] : [];
}

/** 사용자가 움직임을 줄였으면 곧바로 옮긴다. */
export const scrollBehavior = (): ScrollBehavior =>
	window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

const askToReveal = (element: HTMLElement) => element.dispatchEvent(new CustomEvent(REVEAL, { bubbles: true }));

/** 줄을 감춘 탭과 파일, 접기를 바깥부터 열고, 다 펼쳐진 다음 프레임에 그 줄로 옮겨 간다. 관리자의 접기는 줄에서 보낸 이벤트를 듣는다. */
export function revealLines(lines: readonly HTMLElement[]): void {
	for (const line of lines) {
		for (const box of ancestorsOf(line)) {
			if (box.hidden) askToReveal(box);
			if (box instanceof HTMLDetailsElement) box.open = true;
		}
		askToReveal(line);
	}
	requestAnimationFrame(() => lines[0]?.scrollIntoView({ block: "center", behavior: scrollBehavior() }));
}

export interface PreviewLine {
	number: number;
	isLinked: boolean;
	tokens: CodeToken[];
}

/** 그려진 줄에서 읽은 글자와 두 테마의 색. */
const tokensIn = (line: HTMLElement): CodeToken[] =>
	[...line.querySelectorAll<HTMLElement>("[data-token]")].map(({ textContent, style }) => ({
		text: textContent,
		light: style.getPropertyValue("--shiki-light"),
		dark: style.getPropertyValue("--shiki-dark"),
	}));

/** 코드 한 줄: 블로그의 것과, 관리자의 읽기 전용 본문의 것. */
const LINE = ".monti-block-code-line, .monti-block-code-row";

/** 연결된 줄과 그 앞뒤 한 줄. */
export function previewOf(lines: readonly HTMLElement[]): PreviewLine[] {
	const all = [...(lines[0]?.closest("pre")?.querySelectorAll<HTMLElement>(LINE) ?? [])];
	const linked = new Set(lines);
	const isNear = (index: number) => [index - 1, index, index + 1].some((each) => linked.has(all[each]));
	return all.flatMap((line, index) =>
		isNear(index) ? [{ number: index + 1, isLinked: linked.has(line), tokens: tokensIn(line) }] : [],
	);
}
