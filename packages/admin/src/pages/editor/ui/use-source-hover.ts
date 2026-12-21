import { useEffect, useState } from "react";

// 원문 칸에서 가리킨 원문 블록(제목은 필드 키). 짝인 여백의 숨은 단추를 드러낸다. 블록 글, 여백 단추, 그 사이 틈(여백과 글 사이,
// 인용 · 목록의 들여쓴 자리) 어디를 가리켜도 같은 블록이라, 글에서 단추로 옮겨 가는 동안 단추가 사라지지 않는다.

/** 여백 단추에서 뜬 카드 · 알림(포털). 이리로 옮겨 가도 가리킨 블록을 놓지 않는다. */
const FLOATING = '[data-slot="source-block-card"], [role="dialog"], [role="tooltip"]';

/** 틈을 가리킬 때 블록 위아래로 이만큼(px)까지 그 블록으로 본다. */
const SLACK = 4;

/** 가장 안쪽의 원문 블록. 컨테이너(목록 · 인용)는 상태를 갖지 않아 건너뛴다. */
function blockAt(root: HTMLElement, target: Element, known: ReadonlySet<string>): string | null {
	let element = target.closest<HTMLElement>("[data-block-id]");
	while (element && root.contains(element)) {
		const id = element.dataset.blockId;
		if (id !== undefined && known.has(id)) return id;
		element = element.parentElement?.closest<HTMLElement>("[data-block-id]") ?? null;
	}
	return null;
}

/** 틈을 가리킬 때: 세로 자리가 겹치는 제목이나 원문 블록. */
function rowAt(root: HTMLElement, clientY: number, ids: readonly string[]): string | null {
	const title = root.querySelector<HTMLElement>(".ma-source-title[data-source-id]");
	const rows: [string | undefined, Element | null][] = [
		[title?.dataset.sourceId, title],
		...ids.map((id): [string, Element | null] => [id, root.querySelector(`[data-block-id="${CSS.escape(id)}"]`)]),
	];
	for (const [id, element] of rows) {
		if (id === undefined || !element) continue;
		const { top, bottom } = element.getBoundingClientRect();
		if (top - SLACK <= clientY && clientY <= bottom + SLACK) return id;
	}
	return null;
}

function pick(root: HTMLElement, target: Element, clientY: number, ids: readonly string[]): string | null {
	const own = target.closest<HTMLElement>("[data-source-id]");
	if (own && root.contains(own)) return own.dataset.sourceId ?? null;
	return blockAt(root, target, new Set(ids)) ?? rowAt(root, clientY, ids);
}

/** `root`(원문 칸 도화지) 안에서 가리킨 원문 블록 `id`. 원문 칸을 벗어나면 `null`이다. */
export function useSourceHover(root: HTMLElement | null, ids: readonly string[]): string | null {
	const [hovered, setHovered] = useState<string | null>(null);
	const idsKey = ids.join("\n");
	useEffect(() => {
		if (!root) return;
		const list = idsKey ? idsKey.split("\n") : [];
		const move = (event: PointerEvent) => {
			if (event.target instanceof Element) setHovered(pick(root, event.target, event.clientY, list));
		};
		const leave = (event: PointerEvent) => {
			if (event.relatedTarget instanceof Element && event.relatedTarget.closest(FLOATING)) return;
			setHovered(null);
		};
		root.addEventListener("pointermove", move);
		root.addEventListener("pointerleave", leave);
		return () => {
			root.removeEventListener("pointermove", move);
			root.removeEventListener("pointerleave", leave);
		};
	}, [root, idsKey]);
	return hovered;
}
