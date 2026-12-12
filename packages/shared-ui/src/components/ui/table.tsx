import type { ComponentProps } from "react";
import { cn } from "../../lib/utils.ts";

// shadcn/ui(base-nova) table. 짜임(감싸는 칸 · thead · tbody · tfoot · tr · th · td · caption)은 그대로 두고 색과 칸 크기만 Monti로 옮긴다.
// 줄 가리킴(hover)과 고른 줄(selected) 채움은 TableRow에 박혀 있어 쓰는 쪽이 빠뜨릴 수 없다.

type Locked<T extends keyof React.JSX.IntrinsicElements> = Omit<ComponentProps<T>, "className" | "style">;

export type TableProps = Locked<"table">;

/** 표. 넓으면 감싸는 칸 안에서 가로로 스크롤한다. */
export function Table(props: TableProps) {
	return (
		<div data-slot="table-container" className="relative w-full overflow-x-auto">
			<table data-slot="table" className="w-full caption-bottom font-sans text-ink text-type-body" {...props} />
		</div>
	);
}

export function TableHeader(props: Locked<"thead">) {
	return <thead data-slot="table-header" className="[&_tr]:border-border [&_tr]:border-b" {...props} />;
}

export function TableBody(props: Locked<"tbody">) {
	return <tbody data-slot="table-body" className="[&_tr:last-child]:border-0" {...props} />;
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
}

/** 표의 한 줄. 본문(tbody) 줄만 가리키면 hover 채움이 깔리고, 머리·바닥 줄은 그대로다. */
export function TableRow({ selected, ...props }: TableRowProps) {
	return (
		<tr
			data-slot="table-row"
			data-state={selected ? "selected" : undefined}
			className="border-divider border-b transition-colors in-data-[slot=table-body]:hover:bg-hover data-[state=selected]:bg-selected"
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
		"whitespace-nowrap px-1.5 align-middle first:ps-3 last:pe-3",
		align === "end" ? "text-end" : "text-start",
		compact && "w-px",
		grow && "w-full max-w-0 truncate",
	);

export interface TableHeadProps extends Omit<Locked<"th">, "align">, CellLayout {}

export function TableHead({ align, compact, grow, ...props }: TableHeadProps) {
	return (
		<th
			data-slot="table-head"
			className={cn(cell({ align, compact, grow }), "h-10 font-medium text-label text-type-label")}
			{...props}
		/>
	);
}

export interface TableCellProps extends Omit<Locked<"td">, "align">, CellLayout {}

export function TableCell({ align, compact, grow, ...props }: TableCellProps) {
	return <td data-slot="table-cell" className={cn(cell({ align, compact, grow }), "h-10")} {...props} />;
}

export function TableCaption(props: Locked<"caption">) {
	return <caption data-slot="table-caption" className="mt-4 text-muted text-type-caption" {...props} />;
}
