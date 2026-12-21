import { type RefObject, useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import type { TranslationStatus } from "../../../data/types.ts";
import { computeRowOffsets, TITLE_ALIGN_KEY } from "../model/row-align.ts";
import {
	activeViewport,
	buildAlignCss,
	collectSource,
	collectTarget,
	findTopVisible,
	measureTops,
	type ScrollAnchor,
	scrollToKey,
} from "./row-align-dom.ts";

/** 원문 블록 안쪽 패딩(py-1.5 = 6px). 글 첫 줄을 오른쪽 편집기 첫 줄과 맞춘다. */
const SOURCE_TEXT_INSET = 6;

/**
 * 원문 칸과 번역 칸의 연결된 블록 상단 높이를 실시간으로 맞춘다.
 * - 범위 지정 `<style>`만 갱신해 ProseMirror 노드 · 한글 조합 · 되돌리기에 간섭하지 않는다.
 * - 측정 중 `scrollTop`을 저장·복원해 긴 글 하단 입력 시 스크롤 점프를 막는다.
 * - 행 맞춤 토글이나 원문 칸 여닫기 시 보고 있던 최상단 블록의 화면 위치를 이어받는다.
 */
export function useRowAlign({
	containerRef,
	active,
	paneOpen,
	status,
	draftBlockIds,
	pendingPairs,
}: {
	containerRef: RefObject<HTMLElement | null>;
	active: boolean;
	paneOpen: boolean;
	status: TranslationStatus | undefined;
	draftBlockIds: ReadonlySet<string>;
	/** 번역을 시작할 때 비워 둔, 아직 잇지 않은 쌍(원문 블록 `id` → 번역 블록 `id`). 이은 쌍처럼 맞춘다. */
	pendingPairs?: ReadonlyMap<string, string>;
}) {
	const scope = useId();
	const anchorRef = useRef<ScrollAnchor>({ sourceKey: null, sourceOffset: 0, targetKey: null, targetOffset: 0 });
	const prevModeRef = useRef<{ active: boolean; paneOpen: boolean }>({ active, paneOpen });

	// 타이핑할 때마다 `draftBlockIds` Set 참조가 바뀌므로, 실제 연결 쌍 문자열로 안정화해 매 키 입력마다 effect가 재실행되지 않게 한다.
	const linksKey = useMemo(() => {
		const entries: string[] = [];
		for (const block of status?.blocks ?? []) {
			if (block.link && draftBlockIds.has(block.link)) entries.push(`${block.id}=${block.link}`);
		}
		for (const [sourceId, target] of pendingPairs ?? []) entries.push(`${sourceId}=${target}`);
		return entries.join("\n");
	}, [status, draftBlockIds, pendingPairs]);

	const links = useMemo(() => {
		const map = new Map<string, string>([[TITLE_ALIGN_KEY, TITLE_ALIGN_KEY]]);
		if (linksKey) {
			for (const pair of linksKey.split("\n")) {
				const eq = pair.indexOf("=");
				if (eq > 0) map.set(pair.slice(0, eq), pair.slice(eq + 1));
			}
		}
		return map;
	}, [linksKey]);

	// 스크롤할 때마다 현재 화면 최상단 블록을 기억해 두어, 행 맞춤 토글 · 원문 닫기 시 스크롤이 0으로 튀지 않게 한다.
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		const capture = () => {
			const sourceRoot = container.querySelector<HTMLElement>('[data-slot="source-split-source-body"]');
			const targetRoot = container.querySelector<HTMLElement>('[data-slot="source-split-target"]');
			const sharedVp = active ? activeViewport(container) : null;
			const sourceVp =
				sharedVp ?? activeViewport(container.querySelector<HTMLElement>('[data-slot="source-split-source"]'));
			const targetVp = sharedVp ?? activeViewport(targetRoot);
			const s = findTopVisible(sourceRoot, sourceVp, "[data-align-key]");
			const t = findTopVisible(targetRoot, targetVp, "[data-align-key], [data-block-id]");
			if (s.key || t.key) {
				anchorRef.current = {
					sourceKey: s.key,
					sourceOffset: s.offset,
					targetKey: t.key,
					targetOffset: t.offset,
				};
			}
		};
		container.addEventListener("scroll", capture, { capture: true, passive: true });
		return () => container.removeEventListener("scroll", capture, { capture: true });
	}, [containerRef, active]);

	useLayoutEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		container.dataset.alignScope = scope;

		let styleEl = container.querySelector<HTMLStyleElement>(":scope > style[data-row-align]");
		if (!styleEl) {
			styleEl = document.createElement("style");
			styleEl.dataset.rowAlign = "";
			container.prepend(styleEl);
		}
		const targetStyle = styleEl;

		const modeSwitched = prevModeRef.current.active !== active || prevModeRef.current.paneOpen !== paneOpen;
		prevModeRef.current = { active, paneOpen };

		if (!active) {
			targetStyle.textContent = "";
			if (modeSwitched) {
				const { sourceKey, sourceOffset, targetKey, targetOffset } = anchorRef.current;
				const sourceRoot = container.querySelector<HTMLElement>('[data-slot="source-split-source-body"]');
				const targetRoot = container.querySelector<HTMLElement>('[data-slot="source-split-target"]');
				const sourceVp = activeViewport(container.querySelector<HTMLElement>('[data-slot="source-split-source"]'));
				const targetVp = activeViewport(targetRoot);
				scrollToKey(targetRoot, targetVp, targetKey, targetOffset);
				scrollToKey(sourceRoot, sourceVp, sourceKey, sourceOffset);
			}
			return;
		}

		let raf = 0;
		let busy = false;
		let lastCss = "";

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

			const viewport = activeViewport(container);
			const savedScrollTop = viewport?.scrollTop ?? 0;

			busy = true;
			try {
				targetStyle.textContent = "";
				const originTop = body.getBoundingClientRect().top;
				const sourceItems = collectSource(sourceRoot);
				const targetItems = collectTarget(targetRoot);
				const sourceBoxes = measureTops(sourceItems, originTop, SOURCE_TEXT_INSET);
				const targetBoxes = measureTops(targetItems, originTop, 0);
				const offsets = computeRowOffsets(sourceBoxes, targetBoxes, links);
				const nextCss = buildAlignCss(scope, sourceItems, targetItems, offsets.source, offsets.target);
				targetStyle.textContent = nextCss;
				lastCss = nextCss;
				if (viewport) viewport.scrollTop = savedScrollTop;
			} finally {
				busy = false;
			}
		};

		const schedule = () => {
			if (busy || raf !== 0) return;
			raf = requestAnimationFrame(sync);
		};

		sync();

		if (modeSwitched) {
			const { targetKey, targetOffset, sourceKey, sourceOffset } = anchorRef.current;
			const sharedVp = activeViewport(container);
			const targetRoot = container.querySelector<HTMLElement>('[data-slot="source-split-target"]');
			const sourceRoot = container.querySelector<HTMLElement>('[data-slot="source-split-source-body"]');
			if (targetKey) scrollToKey(targetRoot, sharedVp, targetKey, targetOffset);
			else scrollToKey(sourceRoot, sharedVp, sourceKey, sourceOffset);
		}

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
		};
	}, [containerRef, active, paneOpen, links, scope]);
}
