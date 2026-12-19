import { type RefObject, useEffect, useId, useMemo } from "react";
import type { TranslationStatus } from "../../../data/types.ts";
import { computeRowOffsets, type RowBox, TITLE_ALIGN_KEY } from "../model/row-align.ts";

/** 원문 블록 안쪽 패딩(py-1.5 = 6px). 글 첫 줄을 오른쪽 편집기 첫 줄과 맞춘다. */
const SOURCE_TEXT_INSET = 6;

interface MeasuredItem {
	key: string;
	element: HTMLElement;
	baseMargin: number;
	top: number;
}

function collectSource(root: HTMLElement): MeasuredItem[] {
	const items: MeasuredItem[] = [];
	for (const element of root.querySelectorAll<HTMLElement>("[data-align-key]")) {
		const key = element.dataset.alignKey;
		if (key) items.push({ key, element, baseMargin: 0, top: 0 });
	}
	return items;
}

function collectTarget(root: HTMLElement): MeasuredItem[] {
	const items: MeasuredItem[] = [];
	const seen = new Set<string>();
	for (const element of root.querySelectorAll<HTMLElement>("[data-align-key], [data-block-id]")) {
		const key = element.dataset.alignKey ?? element.dataset.blockId;
		if (!key || seen.has(key)) continue;
		if (getComputedStyle(element).display === "contents") continue;
		seen.add(key);
		items.push({ key, element, baseMargin: 0, top: 0 });
	}
	return items;
}

function measureTops(items: MeasuredItem[], originTop: number, inset: number): RowBox[] {
	return items.map((item) => {
		item.baseMargin = Number.parseFloat(getComputedStyle(item.element).marginTop) || 0;
		item.top = item.element.getBoundingClientRect().top - originTop + inset;
		return { key: item.key, top: item.top };
	});
}

/** 2px 배수 그리드에 맞춰 여백을 반올림한다(시각 차이는 최대 1px). */
const snap2 = (px: number) => Math.round(px / 2) * 2;

function buildCss(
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
		rules.push(
			`${prefix} [data-slot="source-split-source-body"] [data-align-key="${CSS.escape(item.key)}"] { margin-top: ${snap2(item.baseMargin + extra)}px; }`,
		);
	}
	for (const item of targetItems) {
		const extra = targetOffsets.get(item.key);
		if (!extra) continue;
		const attr = item.element.dataset.alignKey !== undefined ? "data-align-key" : "data-block-id";
		// 편집기 기본 블록 규칙(.ma-editor-canvas .ProseMirror ...)보다 명시도를 높여 인라인 style 없이 적용한다.
		rules.push(
			`${prefix} [data-slot="source-split-target"] .ma-editor-canvas [${attr}="${CSS.escape(item.key)}"], ` +
				`${prefix} [data-slot="source-split-target"] [${attr}="${CSS.escape(item.key)}"] { margin-top: ${snap2(item.baseMargin + extra)}px; }`,
		);
	}
	return rules.join("\n");
}

/**
 * 원문 칸과 번역 칸의 연결된 블록 상단 높이를 실시간으로 맞춘다.
 * ProseMirror가 관리하는 DOM 노드의 style을 직접 건드리지 않고 범위가 지정된 `<style>` 규칙으로 여백을 주어
 * 입력 · 한글 조합 · 되돌리기에 간섭하지 않는다.
 */
export function useRowAlign({
	containerRef,
	active,
	status,
	draftBlockIds,
}: {
	containerRef: RefObject<HTMLElement | null>;
	active: boolean;
	status: TranslationStatus | undefined;
	draftBlockIds: ReadonlySet<string>;
}) {
	const scope = useId();
	const links = useMemo(() => {
		const map = new Map<string, string>([[TITLE_ALIGN_KEY, TITLE_ALIGN_KEY]]);
		for (const block of status?.blocks ?? []) {
			if (block.link && draftBlockIds.has(block.link)) map.set(block.id, block.link);
		}
		return map;
	}, [status, draftBlockIds]);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		container.dataset.alignScope = scope;

		let styleEl = container.querySelector<HTMLStyleElement>(":scope > style[data-row-align]");
		if (!styleEl) {
			styleEl = document.createElement("style");
			styleEl.dataset.rowAlign = "";
			container.prepend(styleEl);
		}
		if (!active) {
			styleEl.textContent = "";
			return;
		}

		let raf = 0;
		let busy = false;
		let lastCss = "";
		const targetStyle = styleEl;

		const sync = () => {
			raf = 0;
			const body = container.querySelector<HTMLElement>('[data-slot="source-split-body"]');
			const sourceRoot = container.querySelector<HTMLElement>('[data-slot="source-split-source-body"]');
			const targetRoot = container.querySelector<HTMLElement>('[data-slot="source-split-target"]');
			if (!body || !sourceRoot || !targetRoot) {
				targetStyle.textContent = "";
				lastCss = "";
				return;
			}

			busy = true;
			try {
				targetStyle.textContent = "";
				const originTop = body.getBoundingClientRect().top;
				const sourceItems = collectSource(sourceRoot);
				const targetItems = collectTarget(targetRoot);
				const sourceBoxes = measureTops(sourceItems, originTop, SOURCE_TEXT_INSET);
				const targetBoxes = measureTops(targetItems, originTop, 0);
				const offsets = computeRowOffsets(sourceBoxes, targetBoxes, links);
				const nextCss = buildCss(scope, sourceItems, targetItems, offsets.source, offsets.target);
				targetStyle.textContent = nextCss;
				lastCss = nextCss;
			} finally {
				busy = false;
			}
		};

		const schedule = () => {
			if (busy || raf !== 0) return;
			raf = requestAnimationFrame(sync);
		};

		sync();

		const resize = new ResizeObserver(schedule);
		resize.observe(container);
		const body = container.querySelector<HTMLElement>('[data-slot="source-split-body"]');
		const sourceRoot = container.querySelector<HTMLElement>('[data-slot="source-split-source-body"]');
		const targetRoot = container.querySelector<HTMLElement>('[data-slot="source-split-target"]');
		if (body) resize.observe(body);
		if (sourceRoot) resize.observe(sourceRoot);
		if (targetRoot) resize.observe(targetRoot);

		const mutation = new MutationObserver(() => {
			if (!busy) schedule();
		});
		if (sourceRoot) mutation.observe(sourceRoot, { childList: true, subtree: true, characterData: true });
		if (targetRoot) mutation.observe(targetRoot, { childList: true, subtree: true, characterData: true });

		void document.fonts?.ready.then(() => {
			if (lastCss !== "") schedule();
		});

		return () => {
			if (raf !== 0) cancelAnimationFrame(raf);
			resize.disconnect();
			mutation.disconnect();
			targetStyle.textContent = "";
		};
	}, [containerRef, active, links, scope]);
}
