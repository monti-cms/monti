import {
	type ComponentProps,
	type CSSProperties,
	type DragEvent,
	type KeyboardEvent,
	type PointerEvent,
	useRef,
	useState,
} from "react";
import { cn, focusRing } from "../../lib/utils.ts";

// shadcn/ui(base-nova) table. 짜임(감싸는 칸 · thead · tbody · tfoot · tr · th · td · caption)은 그대로 두고 색과 칸 크기만 Monti로 옮긴다.
// 줄 가리킴(hover)과 고른 줄(selected) 채움은 TableRow에 박혀 있어 쓰는 쪽이 빠뜨릴 수 없다.
// `layout="fixed"`와 `TableHead`의 `widthPercent` · `onResize` · `reorderable`로 전체 폭 100%를 유지한 채 인접 열 폭과 열 순서를 조절한다.

type Locked<T extends keyof React.JSX.IntrinsicElements> = Omit<ComponentProps<T>, "className" | "style">;

export interface TableProps extends Locked<"table"> {
	/** 열 너비 계산 방식. `"fixed"`는 표 전체 폭 100% 안에서 비율(`widthPercent`)대로 열을 나눈다. */
	layout?: "auto" | "fixed";
	/** 고정 폭(`compact`) 열들이 차지하는 합계 너비(px). 나머지 폭을 `widthPercent` 열들이 100%로 나눠 갖는다. */
	fixedColumnsWidth?: number;
}

/** 표. */
export function Table({ layout = "auto", fixedColumnsWidth, ...props }: TableProps) {
	const style =
		fixedColumnsWidth === undefined ? undefined : ({ "--table-fixed-px": `${fixedColumnsWidth}px` } as CSSProperties);
	return (
		<div
			data-slot="table-container"
			className={cn("relative w-full", layout === "fixed" ? "overflow-x-clip" : "overflow-x-auto")}
		>
			<table
				data-slot="table"
				data-layout={layout}
				style={style}
				className={cn(
					"w-full caption-bottom border-separate border-spacing-0 font-sans text-ink text-type-menu",
					layout === "fixed" && "table-fixed",
				)}
				{...props}
			/>
		</div>
	);
}

export function TableHeader(props: Locked<"thead">) {
	return (
		<thead
			data-slot="table-header"
			className="sticky top-0 z-10 bg-surface-1 [&_th]:border-divider [&_th]:border-b [&_th]:bg-surface-1"
			{...props}
		/>
	);
}

export function TableBody(props: Locked<"tbody">) {
	return (
		<tbody
			data-slot="table-body"
			className="[&>tr:not([data-state=selected]):not([data-popup-open]):not([data-drop-target]):hover>td]:bg-hover [&>tr:nth-child(even):not([data-state=selected]):not([data-popup-open]):not([data-drop-target]):not(:hover):not(:has(+tr[data-state=selected]))>td]:bg-ink/[0.032] dark:[&>tr:nth-child(even):not([data-state=selected]):not([data-popup-open]):not([data-drop-target]):not(:hover):not(:has(+tr[data-state=selected]))>td]:bg-ink/[0.018] [&>tr[data-drop-target]>td]:bg-selected [&>tr[data-popup-open]>td]:bg-selected [&>tr[data-state=selected]+tr:nth-child(even):not([data-state=selected]):not(:hover)>td]:bg-transparent [&>tr[data-state=selected]+tr[data-state=selected]>td]:rounded-ss-none [&>tr[data-state=selected]+tr[data-state=selected]>td]:rounded-se-none [&>tr[data-state=selected]:has(+tr[data-state=selected])>td]:rounded-ee-none [&>tr[data-state=selected]:has(+tr[data-state=selected])>td]:rounded-es-none [&>tr[data-state=selected]>td]:bg-selected"
			{...props}
		/>
	);
}

export function TableFooter(props: Locked<"tfoot">) {
	return (
		<tfoot
			data-slot="table-footer"
			className="border-border border-t bg-surface-1 font-medium [&>tr]:last:border-b-0"
			{...props}
		/>
	);
}

export interface TableRowProps extends Locked<"tr"> {
	/** 고른 줄. `data-state="selected"`를 달고 selected 채움을 깐다. */
	selected?: boolean;
	/** 드래그한 항목을 내려놓을 수 있는 대상 줄 강조. */
	dropTarget?: boolean;
}

/** 표의 한 줄. Finder 목록처럼 가로선 없이 둥근 알약 채움(번갈아 옅은 줄 · hover · selected)으로 구분한다. */
export function TableRow({ selected, dropTarget, ...props }: TableRowProps) {
	return (
		<tr
			data-slot="table-row"
			data-state={selected ? "selected" : undefined}
			data-drop-target={dropTarget || undefined}
			className="group/row [&[data-drop-target]>td]:bg-selected"
			{...props}
		/>
	);
}

interface CellLayout {
	/** 글자를 칸의 어느 쪽에 붙일지. 수는 `end`. HTML의 낡은 `align` 속성 대신 쓴다. */
	align?: "start" | "end";
	/** 체크박스 · 아이콘 버튼만 든 칸. 내용 너비로 줄어든다. */
	compact?: boolean;
	/** 남는 너비를 모두 차지하는 칸(제목). 넘치는 글자는 말줄임으로 자른다. */
	grow?: boolean;
}

const cell = ({ align, compact, grow }: CellLayout) =>
	cn(
		"whitespace-nowrap px-2 align-middle first:ps-3 last:pe-3",
		align === "end" ? "text-end" : "text-start",
		compact && "w-px in-data-[layout=fixed]:w-11",
		grow && "in-data-[layout=auto]:w-full in-data-[layout=auto]:max-w-0",
	);

const RESIZE_STEP = 16;

export interface TableHeadProps extends Omit<Locked<"th">, "align" | "width">, CellLayout {
	/** 필터·정렬 버튼이 들어가는 머리 칸. 음수 마진 없이 본문 셀과 글자 시작선을 맞추고 hover/focus 잘림을 막는다. */
	interactive?: boolean;
	/** `layout="fixed"` 표에서 고정 칸을 뺀 나머지 폭 가운데 이 열이 차지할 비율(0–100). */
	widthPercent?: number;
	/** TanStack Table `header.getResizeHandler()`처럼 외부 리사이즈 엔진을 바로 연결할 때. */
	resizeHandler?: (event: unknown) => void;
	/** 외부 리사이즈 엔진에서 지금 끌고 있는지. */
	resizing?: boolean;
	/** 오른쪽 경계선 끌기를 시작할 때 호출된다(시작 비율 스냅샷용). */
	onResizeStart?: () => void;
	/** 오른쪽 경계선을 끌어 인접 열과 폭을 나눠 가질 때 호출된다(`deltaPx`, `startWidth`, `nextStartWidth`). */
	onResize?: (deltaPx: number, startWidth: number, nextStartWidth: number) => void;
	/** 경계선을 두 번 누르거나 Home 키를 눌렀을 때 기본 비율로 돌린다. */
	onResetWidth?: () => void;
	/** 너비 조절 손잡이의 접근성 이름. */
	resizeLabel?: string;
	/** 머리를 끌어 열 순서를 바꿀 수 있는지. */
	reorderable?: boolean;
	/** 지금 끌고 있는 열인지. */
	dragging?: boolean;
	/** 끌고 온 열을 놓을 자리(앞/뒤 경계선 강조). */
	dropSide?: "start" | "end";
}

export function TableHead({
	align,
	compact,
	grow,
	interactive,
	widthPercent,
	resizeHandler,
	resizing: externalResizing,
	onResizeStart,
	onResize,
	onResetWidth,
	resizeLabel = "열 너비 조절",
	reorderable,
	dragging,
	dropSide,
	onDragStart,
	children,
	...props
}: TableHeadProps) {
	const headRef = useRef<HTMLTableCellElement>(null);
	const [internalResizing, setInternalResizing] = useState(false);
	const resizing = externalResizing ?? internalResizing;

	const measurePair = () => {
		const startWidth = headRef.current?.getBoundingClientRect().width ?? 120;
		const nextStartWidth = headRef.current?.nextElementSibling?.getBoundingClientRect().width ?? 120;
		return { startWidth, nextStartWidth };
	};

	const startResize = (event: PointerEvent<HTMLButtonElement>) => {
		if (!onResize || event.button !== 0) return;
		event.preventDefault();
		event.stopPropagation();
		const startX = event.clientX;
		const { startWidth, nextStartWidth } = measurePair();
		onResizeStart?.();
		setInternalResizing(true);
		const prevCursor = document.body.style.cursor;
		const prevUserSelect = document.body.style.userSelect;
		document.body.style.cursor = "col-resize";
		document.body.style.userSelect = "none";
		const onMove = (moveEvent: globalThis.PointerEvent) => {
			onResize(moveEvent.clientX - startX, startWidth, nextStartWidth);
		};
		const onUp = () => {
			setInternalResizing(false);
			document.body.style.cursor = prevCursor;
			document.body.style.userSelect = prevUserSelect;
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onUp);
	};

	const resizeByKey = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (!onResize) return;
		if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
			event.preventDefault();
			const { startWidth, nextStartWidth } = measurePair();
			onResizeStart?.();
			onResize(event.key === "ArrowRight" ? RESIZE_STEP : -RESIZE_STEP, startWidth, nextStartWidth);
		} else if (event.key === "Home" && onResetWidth) {
			event.preventDefault();
			onResetWidth();
		}
	};

	const handleDragStart = (event: DragEvent<HTMLTableCellElement>) => {
		if (resizing || (event.target instanceof HTMLElement && event.target.closest("[data-slot=table-resize-handle]"))) {
			event.preventDefault();
			return;
		}
		onDragStart?.(event);
	};

	const widthStyle = widthPercent === undefined ? undefined : { width: `${widthPercent}%` };

	return (
		<th
			ref={headRef}
			data-slot="table-head"
			data-dragging={dragging || undefined}
			data-drop={dropSide}
			draggable={reorderable || undefined}
			style={widthStyle}
			onDragStart={handleDragStart}
			className={cn(
				cell({ align, compact, grow }),
				interactive && "px-0 first:ps-1 last:pe-1",
				"relative h-9 font-medium text-label text-type-label",
				reorderable && "cursor-grab select-none active:cursor-grabbing",
				dragging && "opacity-50",
				"data-[drop=start]:before:pointer-events-none data-[drop=start]:before:absolute data-[drop=start]:before:inset-y-1.5 data-[drop=start]:before:start-0 data-[drop=start]:before:w-0.5 data-[drop=start]:before:rounded-full data-[drop=start]:before:bg-primary",
				"data-[drop=end]:after:pointer-events-none data-[drop=end]:after:absolute data-[drop=end]:after:inset-y-1.5 data-[drop=end]:after:end-0 data-[drop=end]:after:w-0.5 data-[drop=end]:after:rounded-full data-[drop=end]:after:bg-primary",
			)}
			{...props}
		>
			{compact || interactive ? children : <span className="block truncate">{children}</span>}
			{onResize || resizeHandler ? (
				<button
					type="button"
					data-slot="table-resize-handle"
					data-resizing={resizing || undefined}
					aria-label={resizeLabel}
					draggable={false}
					onPointerDown={resizeHandler ? undefined : startResize}
					onMouseDown={resizeHandler ? (event) => resizeHandler(event) : undefined}
					onTouchStart={resizeHandler ? (event) => resizeHandler(event) : undefined}
					onKeyDown={resizeByKey}
					onDoubleClick={(event) => {
						event.stopPropagation();
						onResetWidth?.();
					}}
					onClick={(event) => event.stopPropagation()}
					onDragStart={(event) => event.preventDefault()}
					className={cn(
						focusRing,
						"group/resize absolute inset-y-0 end-0 z-10 flex w-6 cursor-col-resize touch-none select-none items-center justify-end bg-transparent p-0 pe-1",
					)}
				>
					<span
						aria-hidden="true"
						className="h-4 w-0.5 rounded-full bg-transparent transition-colors group-hover/resize:bg-control-ring group-focus-visible/resize:bg-ink group-data-[resizing]/resize:h-6 group-data-[resizing]/resize:bg-ink"
					/>
				</button>
			) : null}
		</th>
	);
}

export interface TableCellProps extends Omit<Locked<"td">, "align">, CellLayout {}

export function TableCell({ align, compact, grow, ...props }: TableCellProps) {
	return (
		<td
			data-slot="table-cell"
			className={cn(
				cell({ align, compact, grow }),
				"h-9 first:rounded-s-lg last:rounded-e-lg",
				!compact && "in-data-[layout=fixed]:truncate",
				grow && "truncate",
			)}
			{...props}
		/>
	);
}

export function TableCaption(props: Locked<"caption">) {
	return <caption data-slot="table-caption" className="mt-4 text-muted text-type-caption" {...props} />;
}
