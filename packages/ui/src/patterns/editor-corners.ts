import { createContext, type RefObject, useContext, useLayoutEffect, useRef, useState } from "react";

// 편집 판 모서리에 겹쳐 서는 막대들(`EditorTopbar`의 좌우 묶음 · `SourceSplit`의 원문 머리)이 함께 보는 상태.
// `EditorShell`이 판 안을 재어 내려 주고, ui 안에서만 쓴다(밖으로 내보내지 않는다).

export interface EditorCorners {
	/** 판 안의 어느 스크롤 칸이든 맨 위에서 내려왔는지. 막대가 캡슐로 떠오른다. */
	floating: boolean;
	/** 좌상단 글 제목을 숨길지: 본문 제목이 아직 보이거나, 제목 48px이 설 자리가 없다. */
	titleHidden: boolean;
	/** 왼쪽 묶음이 원문 머리 · 오른쪽 묶음에 닿지 않는 가장 넓은 폭(px). */
	startMax: number | undefined;
	/** 원문 머리가 비켜 설 폭(px): 왼쪽 묶음이 차지한 만큼. */
	sourceStart: number;
	/** 원문 머리가 비켜 설 폭(px): 오른쪽 묶음이 원문 칸 안으로 들어온 만큼. */
	sourceEnd: number;
}

const REST: EditorCorners = {
	floating: false,
	titleHidden: false,
	startMax: undefined,
	sourceStart: 0,
	sourceEnd: 0,
};

/** 판 끝에서 막대까지, 그리고 막대끼리의 사이(px). */
const GAP = 8;
/** 막대가 덮는 높이(px): 바깥 8 + 묶음 40. 본문 제목이 이 위로 올라가면 지나간 것이다. */
const BAR_HEIGHT = 48;
/** 드러난 제목의 가장 좁은 폭(px, `min-w-12`). */
const TITLE_MIN = 48;
/** 원문 머리가 다 줄었을 때의 폭(px): 28px 단추 둘과 여백. */
const SOURCE_HEADER_MIN = 80;
/** 글 제목이 서 있는 동안 원문 머리에 더 남기는 폭(px): 말줄임한 원문 언어. 이것도 못 남기면 제목이 먼저 물러난다. */
const SOURCE_LABEL_MIN = 32;
/** 원문 머리와 분할선 사이(px, `pe-2.5`). */
const DIVIDER_GAP = 10;

const slot = (root: ParentNode, name: string) => root.querySelector<HTMLElement>(`[data-slot="${name}"]`);

/** `root` 안의 어느 스크롤 칸이든 맨 위에서 내려왔는지. */
export const isScrolled = (root: ParentNode) =>
	[...root.querySelectorAll('[data-slot="scroll-area-viewport"]')].some((viewport) => viewport.scrollTop > 0);

/** 지금 고치거나 읽는 글의 제목. 번역 칸에 제목이 없으면(미번역) 원문 칸의 제목이다. */
function canvasTitle(main: HTMLElement): HTMLElement | null {
	const titles = [...main.querySelectorAll<HTMLElement>('[data-slot="document-canvas-title"]')];
	return titles.find((title) => !title.closest('[data-slot="source-split-source"]')) ?? titles[0] ?? null;
}

/** 왼쪽 묶음에서 제목을 뺀 것들이 말줄임 없이 차지하는 폭. 제목이 있든 없든 같은 값이라, 제목이 나타났다 사라지기를 되풀이하지 않는다. */
function widthWithoutTitle(start: HTMLElement | null): number {
	const others = [...(start?.children ?? [])].filter(
		(child): child is HTMLElement => child instanceof HTMLElement && child.dataset.slot !== "editor-topbar-title",
	);
	// 앞 여백 4 + 뒤 여백 12.
	return others.reduce(
		(sum, child) => sum + GAP + Math.max(child.offsetWidth, child.firstElementChild?.scrollWidth ?? 0),
		16,
	);
}

/** 원문 머리가 선, 열린 원문 칸. */
const openSource = (main: HTMLElement) =>
	main.querySelector<HTMLElement>(
		'[data-slot="source-split"][data-open]:has([data-slot="source-split-header"]) [data-slot="source-split-source"]',
	);

function measure(main: HTMLElement): EditorCorners {
	const box = main.getBoundingClientRect();
	const title = canvasTitle(main);
	const start = slot(main, "editor-topbar-start");
	const actions = slot(main, "editor-topbar-actions");
	const source = openSource(main);
	const titleOnCanvas =
		title !== null && title.getClientRects().length > 0 && title.getBoundingClientRect().bottom > box.top + BAR_HEIGHT;
	const actionsLeft = actions ? actions.getBoundingClientRect().left - box.left : box.width;
	const divider = source ? source.getBoundingClientRect().right - box.left : 0;
	const headerRight = Math.min(divider - DIVIDER_GAP, actionsLeft - GAP);
	const loose = (source ? headerRight - SOURCE_HEADER_MIN - GAP : actionsLeft - GAP) - GAP;
	const withTitle = source ? loose - SOURCE_LABEL_MIN : loose;
	const titleHidden = titleOnCanvas || withTitle - widthWithoutTitle(start) < TITLE_MIN;
	return {
		floating: isScrolled(main),
		titleHidden,
		startMax: Math.max(0, titleHidden ? loose : withTitle),
		sourceStart: source && start ? start.getBoundingClientRect().right - box.left : 0,
		sourceEnd: source ? divider - DIVIDER_GAP - headerRight : 0,
	};
}

/** 잰 값이 그대로면 앞의 것을 돌려주어 다시 그리지 않는다. */
const settle = (next: EditorCorners) => (previous: EditorCorners) =>
	(Object.keys(next) as (keyof EditorCorners)[]).every((key) => next[key] === previous[key]) ? previous : next;

/** `EditorShell`의 흰 판(`ref`)을 지켜보며 모서리 막대들의 상태를 잰다. */
export function useMeasuredCorners(): [RefObject<HTMLDivElement | null>, EditorCorners] {
	const ref = useRef<HTMLDivElement>(null);
	const [corners, setCorners] = useState(REST);

	// 처음 그릴 때와, 잰 값대로 막대가 바뀐 직후에 화면에 보이기 전에 다시 잰다.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `corners`가 바뀌면 막대의 폭이 바뀌어 다시 재야 한다.
	useLayoutEffect(() => {
		if (ref.current) setCorners(settle(measure(ref.current)));
	}, [corners]);

	useLayoutEffect(() => {
		const main = ref.current;
		if (!main) return;
		let frame = 0;
		let stopped = false;
		let watched: Element[] = [];
		let bar: Element | null = null;
		const update = () => {
			frame = 0;
			watch();
			setCorners(settle(measure(main)));
		};
		const schedule = () => {
			if (frame === 0) frame = requestAnimationFrame(update);
		};
		const resize = new ResizeObserver(schedule);
		// 초안 · 발행본을 바꾸거나, 원문 칸을 여닫거나, 행 맞춤이 스크롤 칸을 바꾸면 scroll 이벤트 없이 자리가 달라진다.
		const mutation = new MutationObserver(schedule);
		mutation.observe(main, { childList: true, subtree: true, attributeFilter: ["data-open", "data-scroll"] });
		const watch = () => {
			// 제목 칸은 스크롤도 DOM 변화도 없이 글을 치는 동안 자라고, 원문 칸은 경계를 끌면 폭만 바뀐다.
			const next = [main, canvasTitle(main), openSource(main)].filter((part) => part !== null);
			for (const element of watched) if (!next.some((part) => part === element)) resize.unobserve(element);
			for (const element of next) if (!watched.includes(element)) resize.observe(element);
			watched = next;
			// 막대의 폭은 제 글(제목 · 상태 · 단추 이름)이 바뀔 때만 달라진다. 여기서 정한 상태로 폭이 바뀌는 것이라 크기로 지켜보면
			// 다른 `ResizeObserver`가 도는 중에 다시 바뀌어 브라우저가 오류를 낸다.
			const header = slot(main, "editor-topbar");
			if (header && header !== bar) mutation.observe(header, { childList: true, subtree: true, characterData: true });
			bar = header;
		};
		watch();
		// 웹 글꼴이 늦게 실리면 막대의 폭이 달라진다.
		void document.fonts.ready.then(() => {
			if (!stopped) schedule();
		});
		main.addEventListener("scroll", schedule, { capture: true, passive: true });
		return () => {
			stopped = true;
			cancelAnimationFrame(frame);
			resize.disconnect();
			mutation.disconnect();
			main.removeEventListener("scroll", schedule, { capture: true });
		};
	}, []);

	return [ref, corners];
}

export const EditorCornersContext = createContext<EditorCorners | null>(null);

/** 둘러싼 `EditorShell`의 모서리 상태. 그 밖에 따로 세우면 `null`이다. */
export const useEditorCorners = () => useContext(EditorCornersContext);

/** 모서리 묶음의 모양. 스크롤 맨 위에서는 바탕 없이 평평하고, 떠오르면 불투명한 캡슐이 된다. `cornerSurface`와 함께 쓴다. */
export const CORNER_CAPSULE =
	"pointer-events-auto flex items-center rounded-around-1 p-1 transition-[background-color,box-shadow] duration-150 ease-out data-floating:bg-popover data-floating:shadow-float motion-reduce:transition-none";

/** 떠오른 묶음은 떠 있는 판(`popover`)이라, 안의 채운 면과 켜진 단추가 그 바탕에 맞는 색으로 바뀐다. */
export const cornerSurface = (floating: boolean) =>
	floating ? { "data-floating": "", "data-monti-surface": "popover" } : {};
