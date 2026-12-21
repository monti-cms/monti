import { Columns2, Rows2, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Button, Icon, ScrollArea, Tooltip } from "../foundation.ts";
import { useDragSize } from "../lib/use-drag-size.ts";
import { focusRing } from "../lib/utils.ts";

// 편집 판 안을 원문 칸과 번역 칸으로 나누는 틀. 40px 머리 줄은 열려도 닫혀도 서고, 원문 · 언어 메뉴 · 도구가 모두 없을 때만
// (원문 언어 하나뿐인 글) 사라져 그 높이를 본문에 돌려준다. 번역 칸 머리의 도구는 언어 메뉴 바로 뒤 왼쪽에 모인다.
// `floatingBar`(잇는 중 안내 같은 ModeBar)는 두 칸을 밀지 않고 판 아래 가운데에 뜬다.
// 번역 칸(children)은 여닫거나 행 맞춤을 전환해도 같은 자리에 남아 편집기가 새로 만들어지지 않는다(커서와 되돌리기 기록 유지).

export interface SourceSplitLabels {
	/** 닫혔을 때 원문 칸을 여는 단추. 기본 `원문 보기`. */
	open: string;
	/** 원문 칸 머리의 `×`. 기본 `원문 닫기`. */
	close: string;
	/** 칸 경계 손잡이. 기본 `원문 칸 너비 조절`. */
	resize: string;
	/** 원문 칸(`aside`)의 이름. 기본 `원문`. */
	source: string;
	/** 행 맞춤 토글의 고정 이름. 기본 `행 맞춤`. */
	align: string;
	/** 행 맞춤 토글이 꺼져 있을 때의 툴팁 안내. 기본 `행 맞춤 켜기`. */
	alignOn: string;
	/** 행 맞춤 토글이 켜져 있을 때의 툴팁 안내. 기본 `행 맞춤 끄기`. */
	alignOff: string;
}

export interface SourceSplitProps {
	/** 원문 칸을 여는지. `source`가 없으면 열지 않는다. */
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** 원문 칸 머리(`원문 · 한국어`). */
	sourceLabel: ReactNode;
	/** 읽기 전용 원문(SourceBlock들). 없으면(원문 언어로 볼 때) `원문 보기`도 서지 않는다. */
	source?: ReactNode;
	/** 번역 칸 머리의 앞(LocaleMenu). */
	targetHeader?: ReactNode;
	/** 번역 칸 머리에서 언어 메뉴 뒤에 붙는 도구(TranslationSummary, 나중의 AI 단추). 닫혀도 남는다. */
	toolbar?: ReactNode;
	/** 판 아래 가운데에 뜨는 막대(ModeBar — 블록 잇는 중 안내). 두 칸을 밀지 않고 경계 손잡이 위에 뜬다. */
	floatingBar?: ReactNode;
	/** 원문 칸이 차지하는 몫(0~1). 주면 바깥이 정하고, 없으면 `defaultRatio`에서 시작해 스스로 기억한다. */
	ratio?: number;
	defaultRatio?: number;
	/** 끄는 동안은 `done`이 거짓, 놓거나 글쇠 · 두 번 누르기로 바꾸면 참이다. */
	onRatioChange?: (ratio: number, done: boolean) => void;
	/** 두 칸을 하나의 스크롤로 묶어 행 높이를 맞출지. `onAlignedChange`를 주면 원문 머리에 토글 단추가 선다. */
	aligned?: boolean;
	onAlignedChange?: (aligned: boolean) => void;
	labels?: Partial<SourceSplitLabels>;
	/** 번역 칸: 제목 입력칸과 본문 편집기. */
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
	onOpenChange,
	sourceLabel,
	source,
	targetHeader,
	toolbar,
	floatingBar,
	ratio: ratioProp,
	defaultRatio = 0.5,
	onRatioChange,
	aligned = false,
	onAlignedChange,
	labels,
	children,
}: SourceSplitProps) {
	const {
		open: openLabel = "원문 보기",
		close: closeLabel = "원문 닫기",
		resize: resizeLabel = "원문 칸 너비 조절",
		source: sourceName = "원문",
		align: alignName = "행 맞춤",
		alignOn: alignOnLabel = "행 맞춤 켜기",
		alignOff: alignOffLabel = "행 맞춤 끄기",
	} = labels ?? {};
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
	const split = { "--monti-split": `${ratio * 100}%` } as CSSProperties;
	const alignTooltip = aligned ? alignOffLabel : alignOnLabel;
	const hasHeader = source != null || targetHeader != null || toolbar != null;
	return (
		<div
			ref={setBox}
			data-slot="source-split"
			data-open={shown || undefined}
			data-aligned={shared || undefined}
			style={split}
			className="relative flex size-full min-h-0 min-w-0 flex-col font-sans text-ink"
		>
			{hasHeader ? (
				<div data-slot="source-split-header" className="flex h-10 flex-none items-center border-line-soft border-b">
					{shown ? (
						<div className="flex h-full w-(--monti-split) min-w-0 flex-none items-center gap-1 ps-6 pe-4">
							<span className="min-w-0 truncate font-semibold text-ink-soft text-type-label">{sourceLabel}</span>
							<span className="flex-1" />
							{onAlignedChange ? (
								<Tooltip label={alignTooltip}>
									<Button
										variant={aligned ? "secondary" : "quiet"}
										size="xs"
										iconOnly
										aria-pressed={aligned}
										aria-label={alignName}
										onClick={() => onAlignedChange(!aligned)}
									>
										<Icon icon={Rows2} />
									</Button>
								</Tooltip>
							) : null}
							<Button variant="quiet" size="xs" iconOnly aria-label={closeLabel} onClick={() => onOpenChange(false)}>
								<Icon icon={X} />
							</Button>
						</div>
					) : null}
					<div className="flex h-full min-w-0 flex-1 items-center gap-2 ps-3 pe-3">
						{targetHeader}
						{targetHeader != null ? (
							// 언어 메뉴와 그 뒤(`원문 보기` · 도구) 사이의 선. 뒤에 아무것도 그려지지 않으면 선도 숨는다.
							<span
								data-slot="source-split-separator"
								aria-hidden="true"
								className="h-4 w-px flex-none bg-line-soft last:hidden"
							/>
						) : null}
						{!shown && source != null ? (
							<Button variant="quiet" size="xs" onClick={() => onOpenChange(true)}>
								<Icon icon={Columns2} />
								{openLabel}
							</Button>
						) : null}
						{toolbar}
					</div>
				</div>
			) : null}
			{/* 바깥 ScrollArea는 shared일 때만 켜져, 행 맞춤을 껐다 켜도 children이 새로 마운트되지 않는다. */}
			<div className="flex min-h-0 min-w-0 flex-1 flex-col">
				<ScrollArea scroll={shared}>
					<div
						data-slot="source-split-body"
						className={shared ? "flex min-w-0 items-start" : "flex min-h-0 min-w-0 flex-1 overflow-hidden"}
					>
						{shown ? (
							<aside
								aria-label={sourceName}
								data-slot="source-split-source"
								className={
									shared
										? "flex w-(--monti-split) min-w-0 flex-none flex-col pe-3"
										: "flex h-full w-(--monti-split) min-w-0 flex-none flex-col pe-3"
								}
							>
								{/* 끝 12px은 경계 손잡이(24px)가 덮는 자리라, 스크롤 막대가 손잡이 밑에 깔리지 않게 비운다. */}
								<ScrollArea scroll={!shared}>
									<div data-slot="source-split-source-body" className="flex flex-col gap-3 ps-3 pe-5 pt-10.5 pb-12">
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
			</div>
			{shown ? (
				<SplitDivider
					label={resizeLabel}
					width={width}
					ratio={ratio}
					bounds={bounds}
					onChange={setRatio}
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

/** 누르는 폭 24px의 손잡이와 그 가운데의 선(`before`). 선은 쉴 때 1px `line-soft`, 가리키거나 끌거나 초점이 닿으면 2px `primary`다. */
const DIVIDER =
	"absolute inset-y-0 left-(--monti-split) z-10 m-0 h-auto w-6 -translate-x-1/2 cursor-col-resize touch-none select-none rounded-mark border-0 bg-transparent outline-none before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-line-soft before:transition-[width,background-color] before:duration-150 before:ease-out hover:before:w-0.5 hover:before:bg-primary focus-visible:before:w-0.5 focus-visible:before:bg-primary data-dragging:before:w-0.5 data-dragging:before:bg-primary motion-reduce:before:transition-none";

/**
 * 두 칸 사이의 손잡이. 쉴 때는 1px `line-soft` 선이고, 가리키거나 끌거나 초점이 닿으면 2px `primary` 선이 된다. 누르는 폭은 24px이다.
 * 머리 줄까지 판의 높이를 다 덮어, 머리 줄의 두 칸도 같은 경계에서 나뉜다.
 */
function SplitDivider({
	label,
	width,
	ratio,
	bounds,
	onChange,
	onReset,
}: {
	label: string;
	width: number;
	ratio: number;
	bounds: { min: number; max: number };
	onChange: (ratio: number, done: boolean) => void;
	onReset: () => void;
}) {
	const measured = width > 0;
	const { dragging, handlers } = useDragSize({
		value: ratio * width,
		min: bounds.min,
		max: bounds.max,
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
