import {
	type ComponentProps,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { useUiMessages } from "../../lib/i18n.tsx";
import { cn, focusRing } from "../../lib/utils.ts";
import { useScrollViewport } from "./scroll-area.tsx";

// shadcn/ui(base-nova) table. 줄 구분선도 줄무늬도 없이 호버 채움 · 고른 줄 채움(row-* 토큰)으로 줄을 나눈다.
// `layout="fixed"`와 `TableHead`의 `widthPercent` · `onResize`로 전체 폭 100%를 유지한 채 인접 열 폭을 조절한다.

type Locked<T extends keyof React.JSX.IntrinsicElements> = Omit<ComponentProps<T>, "className" | "style">;

export interface TableProps extends Locked<"table"> {
	/** 열 너비 계산 방식. `"fixed"`는 표 전체 폭 100% 안에서 비율(`widthPercent`)대로 열을 나눈다. */
	layout?: "auto" | "fixed";
	/** 화면 본문(좌우 여백 24px)에 바로 서는 표. 열과 줄은 여백 안에 그대로 두고, 위에 붙은 머리의 바탕과 밑줄만 판의 좌우 끝까지 잇는다. */
	bleed?: boolean;
}

/** 표. */
export function Table({ layout = "auto", bleed = false, ...props }: TableProps) {
	const { sentinelRef, stuck } = useStuckHeader(bleed);
	return (
		<div
			data-slot="table-container"
			className={cn(
				"relative",
				bleed ? "-mx-6 px-6" : "w-full",
				layout === "fixed" ? "overflow-x-clip" : "overflow-x-auto",
			)}
		>
			{bleed ? <div ref={sentinelRef} aria-hidden="true" data-slot="table-sentinel" className="h-0" /> : null}
			{/* 붙은 머리(36px) 뒤에서 좌우 여백까지 덮는 바탕과 밑줄. 높이 0인 칸에 띄워 줄을 밀지 않는다. */}
			{stuck ? (
				<div aria-hidden="true" data-slot="table-stuck-band" className="sticky top-0 z-10 -mx-6 h-0">
					<div className="absolute inset-x-0 top-0 h-9 border-line border-b bg-block" />
				</div>
			) : null}
			<table
				data-slot="table"
				data-layout={layout}
				className={cn(
					"w-full caption-bottom border-separate border-spacing-0 font-sans text-ink text-type-menu",
					layout === "fixed" && "table-fixed",
				)}
				{...props}
			/>
		</div>
	);
}

/** 머리가 스크롤 칸의 맨 위에 붙었는지. 표 바로 위의 높이 0인 표식이 스크롤 칸 위로 지나가면 붙은 것이다. */
function useStuckHeader(enabled: boolean) {
	const sentinelRef = useRef<HTMLDivElement>(null);
	const viewport = useScrollViewport();
	const [stuck, setStuck] = useState(false);
	useEffect(() => {
		const sentinel = sentinelRef.current;
		if (!enabled || !sentinel || !viewport) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (!entry) return;
				// 표가 아직 화면 아래에 있을 때도 보이지 않으므로, 위로 지나간 것만 붙은 것으로 본다.
				setStuck(!entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0));
			},
			{ root: viewport },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [enabled, viewport]);
	return { sentinelRef, stuck };
}

/** 표의 머리. 스크롤하면 위에 붙는다. */
export function TableHeader(props: Locked<"thead">) {
	return (
		<thead
			data-slot="table-header"
			className="sticky top-0 z-10 bg-block [&_th]:border-line [&_th]:border-b [&_th]:bg-block"
			{...props}
		/>
	);
}

/**
 * 표의 몸. 머리 밑줄과 첫 줄 사이를 4px 띄워, 첫 줄의 채움이 밑줄에 붙지 않게 한다.
 * 키보드로 거슬러 올라가 초점을 받은 것은 붙어 있는 머리(36px) 아래로 8px 내려와 가리지 않는다. 브라우저는 초점을 받은 요소의 여백만 보므로 줄이 아니라 그 요소에 단다.
 */
export function TableBody(props: Locked<"tbody">) {
	return (
		<tbody
			data-slot="table-body"
			className="transition-opacity duration-150 before:block before:h-1 before:content-[''] aria-busy:opacity-60 [&>tr:not([data-state=selected]):not([data-popup-open]):not([data-drop-target]):not([data-slot=table-spacer]):hover>td]:bg-row-hover [&>tr[data-drop-target]>td]:bg-row-selected [&>tr[data-popup-open]>td]:bg-row-hover [&>tr[data-state=selected]+tr[data-state=selected]>td]:rounded-ss-none [&>tr[data-state=selected]+tr[data-state=selected]>td]:rounded-se-none [&>tr[data-state=selected]:has(+tr[data-state=selected])>td]:rounded-ee-none [&>tr[data-state=selected]:has(+tr[data-state=selected])>td]:rounded-es-none [&>tr[data-state=selected]>td]:bg-row-selected [&_:is(a,button,input,[tabindex])]:scroll-mt-11"
			{...props}
		/>
	);
}

export function TableFooter(props: Locked<"tfoot">) {
	return (
		<tfoot
			data-slot="table-footer"
			className="border-line border-t bg-block font-medium [&>tr]:last:border-b-0"
			{...props}
		/>
	);
}

export interface TableRowProps extends Locked<"tr"> {
	/** 고른 줄. `data-state="selected"`를 달고 row-selected 채움을 깐다. */
	selected?: boolean;
	/** 드래그한 항목을 내려놓을 수 있는 대상 줄 강조. */
	dropTarget?: boolean;
	/** 현재 드래그 중인 원본 줄을 흐리게 표시한다. */
	dragging?: boolean;
	/** 줄 전체를 눌러 열 수 있을 때 포인터 커서를 켠다. */
	interactive?: boolean;
}

/** 표의 한 줄. 구분선 없이 호버 · 고른 줄 채움으로 구분한다. */
export function TableRow({ selected, dropTarget, dragging, interactive, ...props }: TableRowProps) {
	return (
		<tr
			data-slot="table-row"
			data-state={selected ? "selected" : undefined}
			data-drop-target={dropTarget || undefined}
			data-dragging={dragging || undefined}
			className={cn(
				"group/row data-[dragging]:opacity-40 [&[data-drop-target]>td]:bg-row-selected",
				interactive && "cursor-pointer",
			)}
			{...props}
		/>
	);
}

export interface TableSpacerRowProps {
	/** 그리지 않은 줄들의 높이 합(px). 0 이하면 아무것도 서지 않는다. */
	height: number;
	/** 표의 열 수. */
	colSpan: number;
}

/** 화면 밖이라 그리지 않은 줄들의 자리를 지키는 빈 줄(가상 스크롤). 화면 읽기에는 없고, 가리켜도 칠해지지 않는다. */
export function TableSpacerRow({ height, colSpan }: TableSpacerRowProps) {
	if (height <= 0) return null;
	return (
		<tr
			data-slot="table-spacer"
			ref={(node) => {
				node?.setAttribute("aria-hidden", "true");
			}}
		>
			<td colSpan={colSpan} style={{ height, padding: 0, border: 0 }} />
		</tr>
	);
}

export interface TableGroupRowProps {
	/** 표의 열 수. */
	colSpan: number;
	/** 묶음 이름(`고정됨`). */
	children: ReactNode;
}

/** `TableBody`를 여럿 두어 줄을 묶을 때 묶음마다 맨 위에 서는 이름 줄. 누르거나 고르는 줄이 아니라 가리켜도 칠해지지 않는다. */
export function TableGroupRow({ colSpan, children }: TableGroupRowProps) {
	return (
		<tr data-slot="table-group">
			<th scope="rowgroup" colSpan={colSpan} className="h-9 px-2.5 pt-2 text-start text-ink-soft text-type-label">
				{children}
			</th>
		</tr>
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
		"whitespace-nowrap px-3 align-middle first:ps-2.5 last:pe-2.5",
		align === "end" ? "text-end" : "text-start",
		compact && "w-px in-data-[layout=fixed]:w-11 first:in-data-[layout=fixed]:w-9 first:pe-1",
		grow && "in-data-[layout=auto]:w-full in-data-[layout=auto]:max-w-0",
	);

const RESIZE_STEP = 16;

/** 폭을 조절하지 않는 머리 셀 사이의 14px 세로선. 체크 상자나 아이콘만 든 셀(`compact`) 옆에는 서지 않는다. */
const HEAD_DIVIDER =
	"[&:not([data-compact]):has(+th:not([data-compact]))]:after:pointer-events-none [&:not([data-compact]):has(+th:not([data-compact]))]:after:absolute [&:not([data-compact]):has(+th:not([data-compact]))]:after:end-0 [&:not([data-compact]):has(+th:not([data-compact]))]:after:top-1/2 [&:not([data-compact]):has(+th:not([data-compact]))]:after:h-3.5 [&:not([data-compact]):has(+th:not([data-compact]))]:after:w-px [&:not([data-compact]):has(+th:not([data-compact]))]:after:-translate-y-1/2 [&:not([data-compact]):has(+th:not([data-compact]))]:after:bg-line";

export interface TableHeadProps extends Omit<Locked<"th">, "align" | "width">, CellLayout {
	/** 필터·정렬 버튼이 들어가는 머리 칸. 음수 마진 없이 본문 셀과 글자 시작선을 맞추고 hover/focus 잘림을 막는다. */
	interactive?: boolean;
	/** `layout="fixed"` 표에서 이 열이 차지할 폭. 표 너비에 대한 %(0–100). */
	widthPercent?: number;
	/** 오른쪽 경계선 끌기를 시작할 때 호출된다(시작 비율 스냅샷용). */
	onResizeStart?: () => void;
	/** 오른쪽 경계선을 끌어 인접 열과 폭을 나눠 가질 때 호출된다(`deltaPx`, `startWidth`, `nextStartWidth`). */
	onResize?: (deltaPx: number, startWidth: number, nextStartWidth: number) => void;
	/** 포인터를 떼거나 키보드로 한 번 조절을 마쳤을 때 호출된다(저장 시점). */
	onResizeEnd?: () => void;
	/** 경계선을 두 번 누르거나 Home 키를 눌렀을 때 기본 비율로 돌린다. */
	onResetWidth?: () => void;
	/** 너비 조절 손잡이의 접근성 이름. */
	resizeLabel?: string;
}

export function TableHead(inputProps: TableHeadProps) {
	const uiText = useUiMessages();
	const {
		align,
		compact,
		grow,
		interactive,
		widthPercent,
		onResizeStart,
		onResize,
		onResizeEnd,
		onResetWidth,
		resizeLabel = uiText.resizeColumn,
		children,
		...props
	} = inputProps;

	const headRef = useRef<HTMLTableCellElement>(null);
	const [resizing, setResizing] = useState(false);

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
		setResizing(true);
		const prevCursor = document.body.style.cursor;
		const prevUserSelect = document.body.style.userSelect;
		document.body.style.cursor = "col-resize";
		document.body.style.userSelect = "none";
		const onMove = (moveEvent: globalThis.PointerEvent) => {
			onResize(moveEvent.clientX - startX, startWidth, nextStartWidth);
		};
		const onUp = () => {
			setResizing(false);
			document.body.style.cursor = prevCursor;
			document.body.style.userSelect = prevUserSelect;
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
			onResizeEnd?.();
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
			onResizeEnd?.();
		} else if (event.key === "Home" && onResetWidth) {
			event.preventDefault();
			onResetWidth();
		}
	};

	const widthStyle = widthPercent === undefined ? undefined : { width: `${widthPercent}%` };

	return (
		<th
			ref={headRef}
			data-slot="table-head"
			data-compact={compact || undefined}
			style={widthStyle}
			className={cn(
				cell({ align, compact, grow }),
				interactive && "px-1 first:ps-1 last:pe-1",
				"relative h-9 font-semibold text-ink-soft text-type-caption",
				!compact && !onResize && HEAD_DIVIDER,
			)}
			{...props}
		>
			{compact ? (
				children
			) : interactive ? (
				<span className="relative z-20 inline-flex max-w-full items-center [&_button]:min-w-0 [&_button]:max-w-full [&_button]:shrink">
					{children}
				</span>
			) : (
				<span className="block truncate">{children}</span>
			)}
			{onResize ? (
				<button
					type="button"
					data-slot="table-resize-handle"
					data-resizing={resizing || undefined}
					aria-label={resizeLabel}
					aria-roledescription={uiText.resizeColumnHandle}
					draggable={false}
					onPointerDown={startResize}
					onKeyDown={resizeByKey}
					onDoubleClick={(event) => {
						event.stopPropagation();
						onResetWidth?.();
					}}
					onClick={(event) => event.stopPropagation()}
					onDragStart={(event) => event.preventDefault()}
					className={cn(
						focusRing,
						"group/resize absolute inset-y-0 end-0 z-10 flex w-6 translate-x-1/2 cursor-col-resize touch-none select-none items-center justify-center bg-transparent p-0 rtl:-translate-x-1/2",
					)}
				>
					<span
						aria-hidden="true"
						className="h-3.5 w-px rounded-full bg-line transition-[height,width,background-color] group-hover/resize:h-4 group-hover/resize:w-0.5 group-hover/resize:bg-line-strong group-focus-visible/resize:h-5 group-focus-visible/resize:w-0.5 group-focus-visible/resize:bg-primary group-data-[resizing]/resize:h-5 group-data-[resizing]/resize:w-0.5 group-data-[resizing]/resize:bg-primary"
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
				"h-10 transition-colors first:rounded-s-control last:rounded-e-control",
				!compact && "in-data-[layout=fixed]:truncate",
				grow && "truncate",
			)}
			{...props}
		/>
	);
}

export function TableCaption(props: Locked<"caption">) {
	return <caption data-slot="table-caption" className="mt-4 text-ink-soft text-type-caption" {...props} />;
}
