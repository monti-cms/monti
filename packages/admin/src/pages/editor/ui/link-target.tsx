import { Anchored, Icon, type Spot } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { Link2 } from "lucide-react";
import { useEffect, useState } from "react";

// 클릭 연결 모드에서 누를 블록: 클릭한 자리의 가장 안쪽 말단 블록. 마우스를 올린 블록도 같은 규칙으로 찾아 왼쪽 여백에 연결 표시를 세운다.

const CONTAINER_TAGS = new Set(["UL", "OL", "LI", "BLOCKQUOTE"]);

function isContainerElement(element: Element): boolean {
	if (element.getAttribute("data-slot") === "footnote-item") return false;
	return CONTAINER_TAGS.has(element.tagName) || element.querySelector("[data-block-id]") !== null;
}

/** 클릭한 자리에서 가장 안쪽 말단 블록을 찾는다. 목록 불릿 · 인용 여백 · 체크박스를 눌러도 안쪽 말단 블록으로 해석한다. */
export function pickLeafBlock(target: EventTarget | null): HTMLElement | null {
	if (!(target instanceof Element)) return null;
	let element: Element | null = target.closest("[data-block-id]");
	if (!element) return null;
	if (isContainerElement(element)) {
		element = [...element.querySelectorAll("[data-block-id]")].find((child) => !isContainerElement(child)) ?? null;
	}
	return element instanceof HTMLElement ? element : null;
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
		const over = (event: MouseEvent) => {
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

/** 표시가 설 자리: 채운 면(또는 더 왼쪽으로 내민 블록 상자)의 왼쪽 끝, 블록 첫 줄의 높이. */
function markSpot(root: HTMLElement, element: HTMLElement): Spot {
	const box = element.getBoundingClientRect();
	const style = getComputedStyle(element);
	const inset = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.borderTopWidth) || 0);
	const line = Number.parseFloat(style.lineHeight) || box.height - inset;
	return {
		left: Math.min(root.getBoundingClientRect().left - FILL_BLEED, box.left),
		top: box.top + inset,
		width: 0,
		height: Math.min(line, box.height - inset),
	};
}

/**
 * 연결 모드에서 마우스를 올린 블록의 왼쪽 여백에 서는 연결 표시. 늘 같은 세로줄에 서서, 맨 바깥 블록의 채운 면(원문 삭제 블록은 오류 상자)과는
 * 8px 떨어진다. 인용 · 목록 · 표처럼 안쪽에서 시작하는 블록과는 그만큼 더 떨어진다. 누름을 가로채지 않는다.
 */
export function LinkTargetMark({ editor, target }: { editor: Editor; target: HTMLElement }) {
	const root = editor.view.dom;
	return (
		<Anchored anchor={{ spot: () => markSpot(root, target), context: root }} place="block-left">
			<span
				data-slot="link-target-mark"
				aria-hidden
				className="pointer-events-none me-1 flex size-6 items-center justify-center rounded-mark bg-primary text-on-primary"
			>
				<Icon icon={Link2} size="sm" />
			</span>
		</Anchored>
	);
}
