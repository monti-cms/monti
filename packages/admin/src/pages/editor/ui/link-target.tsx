import { Anchored, LinkTargetBadge, type Spot } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { firstLineHeight } from "./use-unit-boxes.ts";

// 클릭 연결 모드에서 누를 블록: 클릭한 자리의 가장 안쪽 말단 블록. 마우스를 올린 블록도 같은 규칙으로 찾아 왼쪽 여백에 연결 표시를 세운다.

const CONTAINER_TAGS = new Set(["UL", "OL", "LI", "BLOCKQUOTE"]);

function isContainerElement(element: Element): boolean {
	if (element.getAttribute("data-slot") === "footnote-item") return false;
	return CONTAINER_TAGS.has(element.tagName) || element.querySelector("[data-block-id]") !== null;
}

/** 클릭한 자리에서 가장 안쪽 말단 블록을 찾는다. 목록 불릿 · 인용 여백 · 체크박스를 눌러도 안쪽 말단 블록으로 해석한다. */
function pickLeafBlock(target: EventTarget | null): HTMLElement | null {
	if (!(target instanceof Element)) return null;
	let element: Element | null = target.closest("[data-block-id]");
	if (!element) return null;
	if (isContainerElement(element)) {
		element = [...element.querySelectorAll("[data-block-id]")].find((child) => !isContainerElement(child)) ?? null;
	}
	return element instanceof HTMLElement ? element : null;
}

/**
 * 연결 모드에서 본문 칸이 받을 누름: 누른 말단 블록을 `onPick`에 알리고 본문에는 넘기지 않는다. 연결 모드가 아니면 `onPick`을 주지 않는다.
 * 누른 블록의 단추(체크박스 · 각주 번호 · 파일)가 이어지는 click에 반응하지 않게, 손을 뗀 뒤 click까지 삼킨다.
 */
export function useLinkPress(onPick: ((blockId: string) => void) | undefined) {
	const swallowsClick = useRef(false);
	return {
		onMouseDownCapture: (event: MouseEvent) => {
			if (!onPick || event.button !== 0) return;
			const blockId = pickLeafBlock(event.target)?.getAttribute("data-block-id");
			if (!blockId) return;
			event.preventDefault();
			event.stopPropagation();
			swallowsClick.current = true;
			const release = () =>
				setTimeout(() => {
					swallowsClick.current = false;
				}, 0);
			window.addEventListener("mouseup", release, { once: true, capture: true });
			onPick(blockId);
		},
		onClickCapture: (event: MouseEvent) => {
			if (!swallowsClick.current) return;
			swallowsClick.current = false;
			event.preventDefault();
			event.stopPropagation();
		},
	};
}

/**
 * 연결 모드에서 마우스가 올라간, 연결할 수 있는 말단 블록. 저장된 초안에 없는 블록(빈 번역의 임시 문단)은 누를 수 없으므로 고르지 않는다.
 * 연결 모드가 끝나거나 마우스가 본문을 떠나면 비운다.
 */
export function useLinkTarget(
	editor: Editor | null,
	linking: boolean,
	linkable: ReadonlySet<string> | undefined,
): HTMLElement | null {
	const [target, setTarget] = useState<HTMLElement | null>(null);
	const dom = editor?.view.dom ?? null;
	useEffect(() => {
		setTarget(null);
		if (!dom || !linking) return;
		const over = (event: globalThis.MouseEvent) => {
			const element = pickLeafBlock(event.target);
			const id = element?.getAttribute("data-block-id");
			setTarget(element && id && (!linkable || linkable.has(id)) ? element : null);
		};
		const leave = () => setTarget(null);
		dom.addEventListener("mouseover", over);
		dom.addEventListener("mouseleave", leave);
		return () => {
			dom.removeEventListener("mouseover", over);
			dom.removeEventListener("mouseleave", leave);
		};
	}, [dom, linking, linkable]);
	return target?.isConnected ? target : null;
}

/** 마우스를 올린 블록 뒤 채운 면이 본문 왼쪽 끝 밖으로 내민 폭(px). editor.css의 연결 모드 `::before`와 같다. */
const FILL_BLEED = 10;

/**
 * 제 상자의 머리 줄(코드 머리 · 파일 줄 · 그림 위 · 표 첫 줄)에 표시를 맞추는 블록. 원문 그대로 블록과 원문 삭제 블록(오류 상자)은
 * 안 여백이 첫 줄을 정한다.
 */
const HEADED = "[data-monti-code], [data-monti-file], [data-monti-image], .ma-table-wrap";
const ORPHAN = "[data-orphan-block], [data-orphan-block] *";

/**
 * 표시가 설 자리: 채운 면(또는 더 왼쪽으로 내민 블록 상자)의 왼쪽 끝, 블록 첫 줄의 높이. 제 상자가 있는 블록은 원문 칸 여백과 같은
 * 규칙(`firstLineHeight`)으로 상자 머리 줄의 가운데에 선다.
 */
function markSpot(root: HTMLElement, element: HTMLElement): Spot {
	const box = element.getBoundingClientRect();
	const left = Math.min(root.getBoundingClientRect().left - FILL_BLEED, box.left);
	if (element.matches(HEADED) && !element.matches(ORPHAN)) {
		return { left, top: box.top, width: 0, height: firstLineHeight(element, box.height) };
	}
	const style = getComputedStyle(element);
	const inset = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.borderTopWidth) || 0);
	const line = Number.parseFloat(style.lineHeight) || box.height - inset;
	return { left, top: box.top + inset, width: 0, height: Math.min(line, box.height - inset) };
}

/**
 * 연결 모드에서 마우스를 올린 블록의 왼쪽 여백에 서는 연결 표시. 늘 같은 세로줄에 서서, 맨 바깥 글 블록의 채운 면(원문 삭제 블록은
 * 오류 상자)과는 12px(자리 사이 4px + 표시 끝 여백 8px), 제 상자가 있는 블록의 상자와는 22px 떨어진다. 인용 · 목록처럼 안쪽에서 시작하는 블록과는 그만큼 더
 * 떨어진다. 누름을 가로채지 않는다.
 */
export function LinkTargetMark({ editor, target }: { editor: Editor; target: HTMLElement }) {
	const root = editor.view.dom;
	return (
		<Anchored anchor={{ spot: () => markSpot(root, target), context: root }} place="block-left">
			<LinkTargetBadge />
		</Anchored>
	);
}
