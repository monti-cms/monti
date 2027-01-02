import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { ScrollArea } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { useDragSize } from "../lib/use-drag-size.ts";
import { cn, focusRing } from "../lib/utils.ts";
import { CORNER_CAPSULE, cornerSurface, isScrolled, useEditorCorners } from "./editor-corners.ts";

// 편집 판 안을 원문 칸과 번역 칸으로 나누는 틀. 두 칸과 경계선이 모두 판의 맨 위에서 시작하고, `sourceHeader`(칸을 다루는 단추)는 원문 칸 우상단 모서리에 `EditorTopbar`와 같은 캡슐로 겹쳐 선다.
// 닫힌 원문 칸을 여는 단추는 부르는 쪽 상단 막대에, 언어 메뉴 · 바로 가기는 하단 상태 줄에 둔다.
// 두 칸은 같은 `block` 바탕을 쓰고, 사이의 1px `line` 경계선으로만 나뉜다.
// `floatingBar`(잇는 중 안내 같은 ModeBar)는 두 칸을 밀지 않고 판 아래 가운데에 뜬다.
// 두 칸은 여백을 두지 않는다: 양쪽 모두 안에 `DocumentCanvas`를 세워 같은 여백 · 같은 글 폭을 쓴다.
// 번역 칸(children)은 여닫거나 행 맞춤을 전환해도 같은 자리에 남아 편집기가 새로 만들어지지 않는다(커서와 되돌리기 기록 유지).

export interface SourceSplitLabels {
	/** 칸 경계 손잡이. 기본 `원문 칸 너비 조절`. */
	resize: string;
	/** 원문 칸(`aside`)의 이름. 기본 `원문`. */
	source: string;
}

export interface SourceSplitProps {
	/** 원문 칸을 여는지. `source`가 없으면 열지 않는다. */
	open: boolean;
	/** 읽기 전용 원문(`DocumentCanvas`에 세운 원문 글). 없으면(원문 언어로 볼 때) 원문 칸이 서지 않는다. */
	source?: ReactNode;
	/** 원문 칸 우상단 모서리의 캡슐에 담을 28px 단추(`행 맞춤` · 닫기). 원문 언어는 `source`의 제목 위 메타 줄(`DocumentCanvas`의 `meta`)에 둔다. 어느 칸을 스크롤해도 그 자리에 남는다. */
	sourceHeader?: ReactNode;
	/** 판 아래 가운데에 뜨는 막대(ModeBar — 블록 잇는 중 안내). 두 칸을 밀지 않고 경계 손잡이 위에 뜬다. */
	floatingBar?: ReactNode;
	/** 원문 칸이 차지하는 몫(0~1). 주면 바깥이 정하고, 없으면 `defaultRatio`에서 시작해 스스로 기억한다. */
	ratio?: number;
	defaultRatio?: number;
	/** 끄는 동안은 `done`이 거짓, 놓거나 글쇠 · 두 번 누르기로 바꾸면 참이다. */
	onRatioChange?: (ratio: number, done: boolean) => void;
	/** 끌다 그만둘 때의 원래 비율. 생략하면 기존 onRatioChange 계약으로 돌려준다. */
	onRatioCancel?: (ratio: number) => void;
	/** 두 칸을 하나의 스크롤로 묶어 행 높이를 맞출지. */
	aligned?: boolean;
	labels?: Partial<SourceSplitLabels>;
	/** 번역 칸: `DocumentCanvas`에 세운 제목 입력칸과 본문 편집기. */
	children: ReactNode;
}

const MIN_RATIO = 0.25;
const MAX_RATIO = 0.75;
/** 판이 넉넉하면 두 칸 모두 이 폭(px)보다 좁아지지 않는다. */
const MIN_PANE = 240;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 판 폭에서 원문 칸이 가질 수 있는 폭(px). 판이 좁아 두 칸이 240px을 다 못 가지면 몫의 한계(25~75%)만 지킨다. */
function paneBounds(width: number) {
	const min = Math.max(MIN_RATIO * width, MIN_PANE);
	const max = Math.min(MAX_RATIO * width, width - MIN_PANE);
	return min <= max ? { min, max } : { min: MIN_RATIO * width, max: MAX_RATIO * width };
}

/** 원문 칸 | 번역 칸. 칸 경계는 끌거나(←→ 16px씩, Home · End) 두 번 눌러 반으로 되돌린다. */
export function SourceSplit({
	open,
	source,
	sourceHeader,
	floatingBar,
	ratio: ratioProp,
	defaultRatio = 0.5,
	onRatioChange,
	onRatioCancel,
	aligned = false,
	labels,
	children,
}: SourceSplitProps) {
	const uiText = useUiMessages();

	const { resize: resizeLabel = uiText.resizeSource, source: sourceName = uiText.source } = labels ?? {};
	const [box, setBox] = useState<HTMLDivElement | null>(null);
	const width = useWidth(box);
	const [innerRatio, setInnerRatio] = useState(defaultRatio);
	const shown = open && source != null;
	const shared = shown && aligned;
	const bounds = width > 0 ? paneBounds(width) : { min: MIN_RATIO, max: MAX_RATIO };
	const scale = width > 0 ? width : 1;
	const ratio = clamp(ratioProp ?? innerRatio, bounds.min / scale, bounds.max / scale);
	const setRatio = (next: number, done: boolean) => {
		if (ratioProp === undefined) setInnerRatio(next);
		onRatioChange?.(next, done);
	};
	const cancelRatio = (start: number) => {
		if (ratioProp === undefined) setInnerRatio(start);
		if (onRatioCancel) onRatioCancel(start);
		else onRatioChange?.(start, true);
	};
	const split = { "--monti-split": `${ratio * 100}%` } as CSSProperties;
	return (
		<div
			ref={setBox}
			data-slot="source-split"
			data-open={shown || undefined}
			data-floating-bar={floatingBar == null ? undefined : ""}
			data-aligned={shared || undefined}
			style={split}
			className="relative flex size-full min-h-0 min-w-0 flex-col font-sans text-ink"
		>
			{/* 단추가 두 칸의 글보다 앞이라, 글쇠로도 상단 막대 다음에 닿는다. */}
			{shown && sourceHeader ? (
				<SourceHeaderCapsule split={box} shared={shared}>
					{sourceHeader}
				</SourceHeaderCapsule>
			) : null}
			{/* 바깥 ScrollArea는 shared일 때만 켜져, 행 맞춤을 껐다 켜도 children이 새로 마운트되지 않는다. */}
			<ScrollArea scroll={shared} corner="none">
				<div
					data-slot="source-split-body"
					className={shared ? "flex min-w-0 flex-1 items-start" : "flex min-h-0 min-w-0 flex-1 overflow-hidden"}
				>
					{shown ? (
						<aside
							aria-label={sourceName}
							data-slot="source-split-source"
							className={
								shared
									? "flex w-(--monti-split) min-w-0 flex-none flex-col self-stretch"
									: "flex h-full w-(--monti-split) min-w-0 flex-none flex-col"
							}
						>
							{/* 스크롤 막대는 경계선에서 5px 떨어져 선다. 경계 손잡이(선에서 4px까지)와 겹치지 않는다. */}
							{/* 여백과 글 폭은 칸 안의 `DocumentCanvas`가 정해, 번역 칸과 같은 자리에 글이 선다. */}
							<ScrollArea scroll={!shared} corner="none">
								<div data-slot="source-split-source-body" className="flex min-w-0 flex-1 flex-col">
									{source}
								</div>
							</ScrollArea>
						</aside>
					) : null}
					<div
						data-slot="source-split-target"
						className={shared ? "flex min-w-0 flex-1 flex-col" : "flex min-h-0 min-w-0 flex-1 flex-col"}
					>
						{children}
					</div>
				</div>
			</ScrollArea>
			{shown ? (
				<SplitDivider
					label={resizeLabel}
					width={width}
					ratio={ratio}
					bounds={bounds}
					onChange={setRatio}
					onCancel={cancelRatio}
					onReset={() => setRatio(0.5, true)}
				/>
			) : null}
			{floatingBar == null ? null : (
				// PageShell의 floatingBar와 같은 자리. 막대는 경계 손잡이 위에 뜨고, 둘레의 빈 곳은 손잡이를 그대로 누를 수 있다.
				<div
					data-slot="source-split-floating"
					className="motion-safe:fade-in-15 motion-safe:slide-in-from-bottom-2 pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3 duration-150 ease-out *:pointer-events-auto motion-safe:animate-in"
				>
					{floatingBar}
				</div>
			)}
		</div>
	);
}

/**
 * 원문 칸 우상단 모서리에 뜬 머리. 분할선에서 10px 떨어지고, `EditorShell` 안에서 칸이 좁아지면 상단 막대의 두 묶음을 비켜 선다.
 * 둘레의 빈 곳은 아래의 글을 그대로 누를 수 있다.
 */
function SourceHeaderCapsule({
	split,
	shared,
	children,
}: {
	split: HTMLElement | null;
	shared: boolean;
	children: ReactNode;
}) {
	const corners = useEditorCorners();
	// `EditorShell`은 판 안의 모든 스크롤 칸을 보므로, 그 밖에 따로 세웠을 때만 스스로 본다.
	const scrolled = useSourceScrolled(corners ? null : split, shared);
	const { sourceStart: start, sourceEnd: end } = corners ?? { sourceStart: 0, sourceEnd: 0 };
	return (
		<div
			style={{ left: start, width: `calc(var(--monti-split) - ${start + end}px)` }}
			className="pointer-events-none absolute top-0 z-20 flex justify-end p-2 pe-2.5 pt-2.5"
		>
			<div
				data-slot="source-split-header"
				{...cornerSurface(corners?.floating ?? scrolled)}
				className={cn(CORNER_CAPSULE, "flex-none gap-1")}
			>
				{children}
			</div>
		</div>
	);
}

/** 원문이 스크롤되는 칸(함께 스크롤하면 바깥 칸, 아니면 원문 칸)이 맨 위에서 내려왔는지. */
function useSourceScrolled(split: HTMLElement | null, shared: boolean) {
	const [scrolled, setScrolled] = useState(false);
	useEffect(() => {
		if (!split) return;
		const read = () => {
			const root = shared ? split : split.querySelector('[data-slot="source-split-source"]');
			setScrolled(root !== null && isScrolled(root));
		};
		read();
		split.addEventListener("scroll", read, { capture: true, passive: true });
		return () => split.removeEventListener("scroll", read, { capture: true });
	}, [split, shared]);
	return scrolled;
}

/** 판의 폭. 처음 재기 전에는 0이다. */
function useWidth(box: HTMLElement | null) {
	const [width, setWidth] = useState(0);
	useEffect(() => {
		if (!box) return;
		const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
		observer.observe(box);
		return () => observer.disconnect();
	}, [box]);
	return width;
}

/** 누르는 폭 8px(선 양옆 4px)의 손잡이와 그 가운데의 선(`before`). 선은 쉴 때 1px `line`, 가리키거나 끌거나 초점이 닿으면 2px `primary`다. */
const DIVIDER =
	"absolute inset-y-0 left-(--monti-split) z-10 m-0 h-auto w-2 -translate-x-1/2 cursor-col-resize touch-none select-none rounded-mark border-0 bg-transparent outline-none before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-line before:transition-[width,background-color] before:duration-150 before:ease-out hover:before:w-0.5 hover:before:bg-primary focus-visible:before:w-0.5 focus-visible:before:bg-primary data-dragging:before:w-0.5 data-dragging:before:bg-primary motion-reduce:before:transition-none";

/**
 * 두 칸 사이의 손잡이. 쉴 때는 1px `line` 선이고, 가리키거나 끌거나 초점이 닿으면 2px `primary` 선이 된다.
 * 누르는 폭은 8px(선 양옆 4px)이라, 선에서 5px 떨어진 원문 칸의 스크롤 막대와 겹치지 않는다. 판의 높이를 다 덮는다.
 */
function SplitDivider({
	label,
	width,
	ratio,
	bounds,
	onChange,
	onCancel,
	onReset,
}: {
	label: string;
	width: number;
	ratio: number;
	bounds: { min: number; max: number };
	onChange: (ratio: number, done: boolean) => void;
	onCancel: (ratio: number) => void;
	onReset: () => void;
}) {
	const measured = width > 0;
	const { dragging, handlers } = useDragSize({
		value: ratio * width,
		min: bounds.min,
		max: bounds.max,
		onCancel: (start) => {
			if (measured) onCancel(start / width);
		},
		onChange: (next, done) => {
			if (measured) onChange(next / width, done);
		},
	});
	const percent = (value: number) => Math.round(measured ? (value / width) * 100 : value * 100);
	return (
		<hr
			aria-orientation="vertical"
			tabIndex={0}
			aria-label={label}
			aria-valuenow={Math.round(ratio * 100)}
			aria-valuemin={percent(bounds.min)}
			aria-valuemax={percent(bounds.max)}
			data-slot="source-split-divider"
			data-dragging={dragging || undefined}
			className={`${DIVIDER} ${focusRing}`}
			{...handlers}
			onDoubleClick={onReset}
		/>
	);
}
