import type { MouseEvent, ReactNode } from "react";
import { Folder, OverflowMenuHorizontal } from "../icons.ts";
import { Checkbox } from "../primitives/choice.tsx";
import { CutText } from "../primitives/cut-text.tsx";
import { IconButton, IconButtonContext } from "../primitives/icon-button.tsx";
import { useUiLabels } from "../primitives/labels.tsx";
import { DropdownMenu } from "../primitives/menu.tsx";
import { ResizeHandle } from "../primitives/resize-handle.tsx";
import { FilterButton, FilterChip, type FilterSort } from "./filter.tsx";

/** 열 하나의 너비(px). 없으면 남은 자리를 모두 갖는 열이다(제목). */
export type TableColumn = number | undefined;

/** 열 종류의 시작 너비: 체크 열 34(체크 상자가 행 바탕 시작에서 12px 안), ⋯ 하나의 끝 열 46(상자가 끝에서 12px 안). */
export const TABLE_COLUMN = { check: 34, actions: 46 } as const;
/** 남은 자리를 갖는 열은 이보다 좁아지지 않는다: 열이 많으면 표가 넓어지고 가로로 스크롤한다. */
export const TABLE_FLUID_MIN = 200;

export interface TableProps {
	/** 표의 이름(화면 읽기). */
	label: string;
	/** 열마다의 너비. 행의 칸은 이 순서다. */
	columns: readonly TableColumn[];
	/** 새 행을 불러오는 동안: 행이 흐려진다(자리는 그대로). */
	stale?: boolean;
	/** 열 이름 줄이 스크롤하는 페이지 위에 붙는다. */
	stickyHeader?: boolean;
	children: ReactNode;
}

const minWidthOf = (columns: readonly TableColumn[]) =>
	columns.reduce<number>((sum, size) => sum + (size ?? TABLE_FLUID_MIN), 0);

/**
 * 고정 레이아웃 표. 행 높이는 표가 정한다(한 줄 40px, 머리 36px). 첫 칸과 끝 칸은 12px, 다른 칸은 10px 안쪽이다.
 * 표가 자리보다 넓으면(열이 많을 때) 자기 상자 안에서 가로로 스크롤하고, 끝의 ⋯ 칸은 오른쪽에 붙어 늘 눌린다.
 */
export function Table({ label, columns, stale, stickyHeader, children }: TableProps) {
	return (
		<div className="mt-table-scroll">
			<table
				className="mt-table"
				aria-label={label}
				data-stale={stale || undefined}
				data-sticky={stickyHeader || undefined}
				style={{ minWidth: minWidthOf(columns) }}
			>
				<colgroup>
					{columns.map((size, index) => (
						// 열은 순서 말고는 이름이 없다.
						// biome-ignore lint/suspicious/noArrayIndexKey: 열의 자리 자체가 열이다.
						<col key={index} style={size === undefined ? undefined : { width: size }} />
					))}
				</colgroup>
				{children}
			</table>
		</div>
	);
}

/** 열 이름 줄(36px, 아래 `border-default` 선 하나). 고른 행이 있으면 같은 자리에 `BulkBar`를 둔다. */
export function TableHeader({ children }: { children: ReactNode }) {
	return (
		<thead className="mt-table-head">
			<tr>{children}</tr>
		</thead>
	);
}

export function TableBody({ children }: { children: ReactNode }) {
	return <tbody className="mt-table-body">{children}</tbody>;
}

export interface ColumnHeaderProps {
	/** 열 이름. 이름표라 줄을 바꿀 뿐 자르지 않는다. */
	label: string;
	/** 숫자, 날짜, 크기 열은 끝에 맞춘다(이름도 같은 쪽). */
	align?: "start" | "end";
	/** 열의 메뉴(정렬, 거를 값, 숨기기). 있으면 이름이 메뉴를 여는 버튼이다. */
	menu?: ReactNode;
	sort?: FilterSort;
	/** 켜진 필터: 이름 자리에 칩이 선다(점 없음). */
	filter?: { value: ReactNode; named?: boolean; onClear?: () => void; clearLabel?: string };
	/**
	 * 열 너비를 끌어 바꾼다(60–480px): 손잡이는 이 열의 오른쪽 경계 안쪽이다. 남은 자리를 갖는 열(제목)이 그만큼 넓어지거나 좁아진다.
	 * 너비는 화면이 쥐고 `Table columns`로 돌려준다.
	 */
	resize?: {
		value: number;
		onChange: (value: number, commit: boolean) => void;
		onReset: () => void;
		label?: string;
		resizing?: boolean;
	};
}

/** 끌어 바꾸는 열 너비의 범위. */
export const COLUMN_WIDTH_RANGE = { min: 60, max: 480 } as const;

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

/** 열 이름 칸: 메뉴가 없으면 글자, 있으면 `FilterButton`, 필터가 켜지면 같은 자리의 `FilterChip`. */
export function ColumnHeader({ label, align = "start", menu, sort, filter, resize }: ColumnHeaderProps) {
	const menuAlign = align === "end" ? "end" : "start";
	let content: ReactNode;
	if (filter)
		content = (
			<FilterChip
				label={label}
				value={filter.value}
				named={filter.named}
				onClear={filter.onClear}
				clearLabel={filter.clearLabel}
				menu={menu}
				align={menuAlign}
			/>
		);
	else if (menu !== undefined || sort)
		content = <FilterButton label={label} menu={menu} sort={sort} align={menuAlign} />;
	else content = <span className="mt-table-col-name">{label}</span>;
	return (
		<th className="mt-table-col" scope="col" data-align={align} aria-sort={sort ? ARIA_SORT[sort] : undefined}>
			{content}
			{resize && (
				<ResizeHandle
					value={resize.value}
					min={COLUMN_WIDTH_RANGE.min}
					max={COLUMN_WIDTH_RANGE.max}
					onChange={resize.onChange}
					onReset={resize.onReset}
					label={resize.label}
					resizing={resize.resizing}
				/>
			)}
		</th>
	);
}

export interface SelectAllProps {
	/** 이 쪽의 행을 얼마나 골랐는지: 일부면 가운데 가로줄이다. */
	state: "none" | "some" | "all";
	/** 누르면 지금 쪽만 고르거나 모두 푼다. */
	onChange: (next: boolean) => void;
	label?: string;
	/** 고를 행이 없다(빈 표, 맞는 것 없음): 꺼진 빈 상자. */
	disabled?: boolean;
}

/** 체크 열의 머리: 행 체크와 같은 세로선의 전체 고르기. */
export function SelectAll({ state, onChange, label, disabled }: SelectAllProps) {
	const labels = useUiLabels();
	return (
		<th className="mt-table-check mt-table-col" scope="col">
			<Checkbox
				checked={!disabled && state === "all"}
				indeterminate={!disabled && state === "some"}
				disabled={disabled}
				onCheckedChange={(next) => onChange(next)}
				aria-label={label ?? labels.selectAll}
			/>
		</th>
	);
}

/** ⋯ 열의 머리(이름이 없다). 열을 더하는 +를 담을 수 있다. */
export function HeadEnd({ children }: { children?: ReactNode }) {
	return (
		<th className="mt-table-actions mt-table-col" scope="col">
			{children && (
				<span className="mt-table-actions-in">
					<IconButtonContext value={{ size: "xs" }}>{children}</IconButtonContext>
				</span>
			)}
		</th>
	);
}

export interface TableRowProps {
	children: ReactNode;
	/** 고른 행: `bg-selected`, 표의 사각형 안에만(둥근 모서리 없음). */
	selected?: boolean;
	/** 지금 정말 열 수 없는 행(.45). 까닭은 행 안의 글로 말한다. */
	disabled?: boolean;
	/** 제목 아래 둘째 줄이 있는 행(위아래 16px). */
	twoLine?: boolean;
}

/** 스스로 누름을 받는 것: 행의 링크로 넘기지 않는다. */
const OWN_PRESS = "a, button, input, label, select, textarea, [role=checkbox], [role=menuitem], [data-row-own]";

/** 행 어디를 눌러도 행의 링크(`RowTitle href` 또는 `onOpen`)가 열린다. 체크, ⋯, 칸 안의 버튼은 제 일을 한다. */
function openFromRow(event: MouseEvent<HTMLTableRowElement>) {
	const target = event.target;
	if (!(target instanceof Element) || target.closest(OWN_PRESS)) return;
	if (target.closest("tr") !== event.currentTarget) return;
	const selection = globalThis.getSelection?.();
	if (selection && !selection.isCollapsed) return;
	event.currentTarget.querySelector<HTMLElement>("[data-row-link]")?.click();
}

/** 표의 행 하나. 가리키면 `bg-muted`, 고르면 `bg-selected`. 모서리는 늘 각지다. */
export function TableRow({ children, selected, disabled, twoLine }: TableRowProps) {
	return (
		<tr
			className="mt-table-row"
			aria-selected={selected ?? undefined}
			aria-disabled={disabled || undefined}
			data-two-line={twoLine || undefined}
			onClick={openFromRow}
		>
			{children}
		</tr>
	);
}

export interface TableCellProps {
	children?: ReactNode;
	align?: "start" | "end";
	/** 값을 한 줄로 자르고, 잘렸을 때만 가리키면 툴팁이 온전한 값을 말한다. */
	truncate?: boolean;
	/** 툴팁이 말할 온전한 값(칸이 줄여 적은 값일 때). */
	whole?: string;
	/** 줄을 바꾸는 칸: 높이를 내용에서 받고 위아래 10px. */
	wrap?: boolean;
	tone?: "muted" | "subtle";
	/** 적힌 그대로의 값(크기, 치수, 날짜의 숫자). */
	mono?: boolean;
}

/** 값 칸. 끝에 맞춘 칸은 자릿수가 다른 숫자가 같은 줄에서 끝나도록 `tabular-nums`다. */
export function TableCell({ children, align = "start", truncate, whole, wrap, tone, mono }: TableCellProps) {
	return (
		<td className="mt-table-cell" data-align={align} data-wrap={wrap || undefined} data-tone={tone}>
			{truncate ? (
				<CutText whole={whole} mono={mono}>
					{children}
				</CutText>
			) : (
				<span className="mt-table-value" data-mono={mono || undefined}>
					{children}
				</span>
			)}
		</td>
	);
}

export interface RowCheckProps {
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
	/** "‹제목› 고르기". */
	label: string;
}

/** 체크 열의 칸: 체크 상자는 행 바탕의 시작에서 12px 안, 늘 보인다. */
export function RowCheck({ checked, onCheckedChange, label }: RowCheckProps) {
	return (
		<td className="mt-table-cell mt-table-check">
			<Checkbox checked={checked} onCheckedChange={onCheckedChange} aria-label={label} />
		</td>
	);
}

export interface RowTitleProps {
	/** 제목(값): 자리가 모자라면 주소가 먼저 줄고, 그다음 제목이 "…"로 잘린다. */
	title: ReactNode;
	/** 제목의 온전한 글(제목이 글자가 아닐 때 툴팁이 말할 것). */
	whole?: string;
	/** 제목 뒤 12px의 흐린 mono 주소(적힌 그대로의 값). */
	address?: string;
	/** 제목 뒤의 사람이 읽는 말("글 2"). */
	note?: ReactNode;
	/** 앞에 16px 폴더 아이콘과 8px. */
	folder?: boolean;
	/** 제목이 비었다: `title`에 준 자리 표시 말("제목 없음")을 `fg-subtle`로 적는다. */
	untitled?: boolean;
	/** 행이 여는 주소. 행 전체가 이 링크다. */
	href?: string;
	/** 주소 없이 여는 행(패널을 여는 행). */
	onOpen?: () => void;
}

/** 행의 제목 칸. 제목은 행 전체를 덮는 링크라 행 어디를 눌러도 열리고, 키보드가 오면 행 둘레에 고리를 그린다. */
export function RowTitle({ title, whole, address, note, folder, untitled, href, onOpen }: RowTitleProps) {
	const words = (
		<CutText whole={whole} tone={untitled ? "subtle" : undefined}>
			{title}
		</CutText>
	);
	let head: ReactNode = words;
	if (href !== undefined)
		head = (
			<a className="mt-row-link" href={href} data-row-link="" draggable={false}>
				{words}
			</a>
		);
	else if (onOpen)
		head = (
			<button type="button" className="mt-row-link" data-row-link="" onClick={onOpen}>
				{words}
			</button>
		);
	return (
		<td className="mt-table-cell">
			<span className="mt-row-title" data-folder={folder || undefined}>
				{folder && (
					<span className="mt-row-title-icon" aria-hidden="true">
						<Folder />
					</span>
				)}
				<span className="mt-row-title-line">
					<span className="mt-row-title-main">{head}</span>
					{address !== undefined && (
						<span className="mt-row-title-tail" data-row-own="">
							<CutText mono tone="faint" yields>
								{address}
							</CutText>
						</span>
					)}
					{note !== undefined && <span className="mt-row-title-note">{note}</span>}
				</span>
			</span>
		</td>
	);
}

/** 끝 칸: 24px 아이콘 버튼들(`RowMore`, `IconButton`). 상자는 행 바탕의 끝에서 12px 안에서 끝나고, 가리킨 바탕도 행 안이다. */
export function RowActions({ children }: { children?: ReactNode }) {
	return (
		<td className="mt-table-actions mt-table-cell">
			<span className="mt-table-actions-in">
				<IconButtonContext value={{ size: "xs" }}>{children}</IconButtonContext>
			</span>
		</td>
	);
}

/** 행의 ⋯: 작은 둥근 아이콘 버튼(24px, 4px 모서리)과 그 메뉴. */
export function RowMore({ menu, label }: { menu: ReactNode; label?: string }) {
	const labels = useUiLabels();
	return (
		<DropdownMenu
			align="end"
			trigger={
				<IconButton label={label ?? labels.more} size="xs">
					<OverflowMenuHorizontal />
				</IconButton>
			}
		>
			{menu}
		</DropdownMenu>
	);
}

export interface NoMatchRowProps {
	/** "맞는 것이 없습니다." */
	message: ReactNode;
	/** 걸린 것을 푸는 버튼("검색어 지우기", "필터 해제", "모두 지우기"). */
	action?: ReactNode;
	/** 표의 열 수. */
	span: number;
}

/** 찾거나 걸러서 맞는 행이 없을 때의 한 줄(빈 상태가 아니다). */
export function NoMatchRow({ message, action, span }: NoMatchRowProps) {
	return (
		<tr className="mt-table-nomatch">
			<td colSpan={span}>
				<span className="mt-table-nomatch-in">
					<span>{message}</span>
					{action}
				</span>
			</td>
		</tr>
	);
}
