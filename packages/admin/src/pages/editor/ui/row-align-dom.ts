// 행 맞춤의 DOM 측정 · 선택자 생성 · 스크롤 앵커 도우미.

import type { RowBox } from "../model/row-align.ts";

export interface MeasuredItem {
	key: string;
	/** 실제 margin-top을 적용할 바깥 레이아웃 요소(li · ul/ol · blockquote · .react-renderer 등). */
	host: HTMLElement;
	/** 이 `host`를 정확히 가리키는 CSS 선택자(scope 접두 제외). */
	selector: string;
	baseMargin: number;
	top: number;
}

export interface ScrollAnchor {
	sourceKey: string | null;
	sourceOffset: number;
	targetKey: string | null;
	targetOffset: number;
}

/** 2px 배수 그리드에 맞춰 최종 margin-top을 반올림한다. */
const snap2 = (px: number) => Math.round(px / 2) * 2;

export function activeViewport(root: HTMLElement | null): HTMLElement | null {
	return (
		root?.querySelector<HTMLElement>(
			'[data-slot="scroll-area"][data-scroll="on"] > [data-slot="scroll-area-viewport"]',
		) ?? null
	);
}

/**
 * `[data-block-id]` 요소에 대응하는 가장 바깥 레이아웃 호스트와 선택자를 구한다.
 * - 목록 첫 항목 → `ul`/`ol`, 나머지 항목 → `li` (체크리스트 체크박스와 글머리 기호가 함께 움직임)
 * - 인용 첫 문단 → `blockquote` (인용 세로선이 첫 줄과 함께 움직임)
 * - 코드·이미지·파일 NodeView → `.react-renderer` (`+ ⋮⋮` 블록 손잡이가 블록과 함께 움직임)
 */
function resolveTargetHost(element: HTMLElement, attr: "data-align-key" | "data-block-id", key: string) {
	const escaped = CSS.escape(key);
	if (attr === "data-align-key") {
		return { host: element, selector: `[data-slot="source-split-target"] [data-align-key="${escaped}"]` };
	}

	const listItem = element.closest<HTMLElement>("li");
	if (listItem) {
		const firstInItem = listItem.querySelector<HTMLElement>("[data-block-id]");
		if (listItem === element || firstInItem === element) {
			const list = listItem.parentElement;
			const isFirstItem =
				list && (list.tagName === "UL" || list.tagName === "OL") && list.firstElementChild === listItem;
			if (isFirstItem) {
				const tag = list.tagName.toLowerCase();
				const sel =
					listItem === element
						? `${tag}:has(> [data-block-id="${escaped}"]:first-child)`
						: `${tag}:has(> li:first-child [data-block-id="${escaped}"])`;
				return { host: list, selector: `[data-slot="source-split-target"] .ma-editor-canvas ${sel}` };
			}
			const sel = listItem === element ? `[data-block-id="${escaped}"]` : `li:has([data-block-id="${escaped}"])`;
			return { host: listItem, selector: `[data-slot="source-split-target"] .ma-editor-canvas ${sel}` };
		}
	}

	const quote = element.closest<HTMLElement>("blockquote");
	if (quote && quote.firstElementChild === element) {
		return {
			host: quote,
			selector: `[data-slot="source-split-target"] .ma-editor-canvas blockquote:has(> [data-block-id="${escaped}"]:first-child)`,
		};
	}

	const renderer = element.closest<HTMLElement>(".react-renderer");
	if (renderer) {
		return {
			host: renderer,
			selector: `[data-slot="source-split-target"] .ma-editor-canvas .react-renderer:has([data-block-id="${escaped}"])`,
		};
	}

	return {
		host: element,
		selector: `[data-slot="source-split-target"] .ma-editor-canvas [data-block-id="${escaped}"], [data-slot="source-split-target"] [data-block-id="${escaped}"]`,
	};
}

export function collectSource(root: HTMLElement): MeasuredItem[] {
	const items: MeasuredItem[] = [];
	for (const element of root.querySelectorAll<HTMLElement>("[data-align-key]")) {
		const key = element.dataset.alignKey;
		if (!key) continue;
		items.push({
			key,
			host: element,
			selector: `[data-slot="source-split-source-body"] [data-align-key="${CSS.escape(key)}"]`,
			baseMargin: 0,
			top: 0,
		});
	}
	return items;
}

export function collectTarget(root: HTMLElement): MeasuredItem[] {
	const items: MeasuredItem[] = [];
	const seenKeys = new Set<string>();
	const seenHosts = new Set<HTMLElement>();
	for (const element of root.querySelectorAll<HTMLElement>("[data-align-key], [data-block-id]")) {
		const attr = element.dataset.alignKey !== undefined ? "data-align-key" : "data-block-id";
		const key = element.dataset.alignKey ?? element.dataset.blockId;
		if (!key || seenKeys.has(key)) continue;
		if (getComputedStyle(element).display === "contents") continue;
		const { host, selector } = resolveTargetHost(element, attr, key);
		if (seenHosts.has(host)) {
			// 컨테이너 id보다 실제 링크되는 리프 블록 id가 우선하도록 기존 항목을 덮어쓴다.
			const prevIndex = items.findIndex((item) => item.host === host);
			if (prevIndex !== -1) items[prevIndex] = { key, host, selector, baseMargin: 0, top: 0 };
			seenKeys.add(key);
			continue;
		}
		seenKeys.add(key);
		seenHosts.add(host);
		items.push({ key, host, selector, baseMargin: 0, top: 0 });
	}
	return items;
}

export function measureTops(items: MeasuredItem[], originTop: number, inset: number): RowBox[] {
	return items.map((item) => {
		item.baseMargin = Number.parseFloat(getComputedStyle(item.host).marginTop) || 0;
		item.top = item.host.getBoundingClientRect().top - originTop + inset;
		return { key: item.key, top: item.top };
	});
}

export function buildAlignCss(
	scope: string,
	sourceItems: readonly MeasuredItem[],
	targetItems: readonly MeasuredItem[],
	sourceOffsets: ReadonlyMap<string, number>,
	targetOffsets: ReadonlyMap<string, number>,
): string {
	const prefix = `[data-align-scope="${CSS.escape(scope)}"]`;
	const rules: string[] = [];
	for (const item of sourceItems) {
		const extra = sourceOffsets.get(item.key);
		if (!extra) continue;
		rules.push(`${prefix} ${item.selector} { margin-top: ${snap2(item.baseMargin + extra)}px; }`);
	}
	for (const item of targetItems) {
		const extra = targetOffsets.get(item.key);
		if (!extra) continue;
		const parts = item.selector.split(", ").map((part) => `${prefix} ${part}`);
		rules.push(`${parts.join(", ")} { margin-top: ${snap2(item.baseMargin + extra)}px; }`);
	}
	return rules.join("\n");
}

export function findTopVisible(root: HTMLElement | null, viewport: HTMLElement | null, selector: string) {
	if (!root || !viewport) return { key: null, offset: 0 };
	const viewTop = viewport.getBoundingClientRect().top;
	for (const el of root.querySelectorAll<HTMLElement>(selector)) {
		const rect = el.getBoundingClientRect();
		if (rect.bottom > viewTop + 4) {
			const key = el.dataset.alignKey ?? el.dataset.blockId ?? null;
			return { key, offset: rect.top - viewTop };
		}
	}
	return { key: null, offset: 0 };
}

export function scrollToKey(
	root: HTMLElement | null,
	viewport: HTMLElement | null,
	key: string | null,
	offset: number,
) {
	if (!root || !viewport || !key) return;
	const escaped = CSS.escape(key);
	const el = root.querySelector<HTMLElement>(`[data-align-key="${escaped}"], [data-block-id="${escaped}"]`);
	if (!el) return;
	const delta = el.getBoundingClientRect().top - viewport.getBoundingClientRect().top - offset;
	if (Math.abs(delta) > 1) viewport.scrollTop += delta;
}
