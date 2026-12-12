import { ArrowDown, ArrowUp, ChevronDown, Folder, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../primitives/button.tsx";
import { Checkbox } from "../primitives/choice.tsx";
import { Icon } from "../primitives/icon.tsx";
import { Menu } from "../primitives/menu.tsx";
import { Chip } from "../primitives/surface.tsx";

export interface FilterChip {
	id: string;
	/** 예: "상태" */
	label: string;
	/** 예: "발행됨" */
	value: string;
}

export interface FilterBarProps {
	chips: readonly FilterChip[];
	onRemove?: (id: string) => void;
	addLabel?: string;
	onAdd?: () => void;
	/** 오른쪽 끝에 붙는 것(정렬, 개수 등). */
	trailing?: ReactNode;
}

/** 목록 위의 걸러내기 줄. 칩마다 지우기가 있고, 끝에 새 필터 추가가 있다. */
export function FilterBar({ chips, onRemove, addLabel = "필터", onAdd, trailing }: FilterBarProps) {
	return (
		<div className="monti-filterbar">
			{chips.map((chip) => (
				<Chip key={chip.id} onRemove={() => onRemove?.(chip.id)} removeLabel={`${chip.label} 필터 지우기`}>
					<span className="monti-filter-key">{chip.label}</span>
					{chip.value}
				</Chip>
			))}
			<Button variant="quiet" size="xs" onClick={onAdd}>
				<Icon icon={Plus} size="sm" />
				{addLabel}
			</Button>
			{trailing ? <span className="monti-filterbar-trailing">{trailing}</span> : null}
		</div>
	);
}

export interface Column<Row> {
	id: string;
	header: ReactNode;
	/** CSS 너비. 없으면 남는 폭을 나눠 가진다. */
	width?: string;
	align?: "start" | "end";
	render: (row: Row) => ReactNode;
}

export interface DataTableProps<Row> {
	columns: ReadonlyArray<Column<Row>>;
	rows: readonly Row[];
	getKey: (row: Row) => string;
	/** 주면 맨 앞에 체크 칸이 선다. */
	selected?: ReadonlySet<string>;
	onSelectedChange?: (next: Set<string>) => void;
	/** 행 끝의 … 같은 동작. 가리키거나 고른 행에서만 보인다. */
	rowActions?: (row: Row) => ReactNode;
	/** 행 끝 칸의 머리(예: 열 더하기 +). */
	actionsHeader?: ReactNode;
	/** 글 행 위에 서는 폴더 행: 체크 없이 아이콘과 이름만. */
	folders?: ReadonlyArray<{ id: string; name: string; href: string }>;
	/** 폴더 행의 이름이 서는 열(id). 없으면 첫 열. */
	folderColumn?: string;
	"aria-label": string;
}

/** 네모난 행의 표. 가리킨 행과 고른 행은 모서리 없는 면으로 칠한다. */
export function DataTable<Row>({
	columns,
	rows,
	getKey,
	selected,
	onSelectedChange,
	rowActions,
	actionsHeader,
	folders,
	folderColumn,
	...rest
}: DataTableProps<Row>) {
	const folderAt = Math.max(
		0,
		columns.findIndex((column) => column.id === folderColumn),
	);
	const selectable = selected !== undefined;
	const keys = rows.map(getKey);
	const count = keys.filter((key) => selected?.has(key)).length;
	const toggle = (key: string, on: boolean) => {
		const next = new Set(selected);
		if (on) next.add(key);
		else next.delete(key);
		onSelectedChange?.(next);
	};
	return (
		<table className="monti-table" aria-label={rest["aria-label"]}>
			<colgroup>
				{selectable ? <col style={{ width: "44px" }} /> : null}
				{columns.map((column) => (
					<col key={column.id} style={column.width ? { width: column.width } : undefined} />
				))}
				{rowActions || actionsHeader ? <col style={{ width: "48px" }} /> : null}
			</colgroup>
			<thead>
				<tr>
					{selectable ? (
						<th className="monti-table-check">
							<Checkbox
								aria-label="모두 고르기"
								checked={count > 0 && count === keys.length}
								indeterminate={count > 0 && count < keys.length}
								onCheckedChange={(on) => onSelectedChange?.(on ? new Set(keys) : new Set())}
							/>
						</th>
					) : null}
					{columns.map((column) => (
						<th key={column.id} data-align={column.align}>
							{column.header}
						</th>
					))}
					{rowActions || actionsHeader ? <th className="monti-table-actions-head">{actionsHeader}</th> : null}
				</tr>
			</thead>
			<tbody>
				{folders?.map((folder) => (
					<tr key={folder.id} className="monti-table-folder">
						{selectable ? <td className="monti-table-check" /> : null}
						{folderAt > 0 ? <td colSpan={folderAt} /> : null}
						<td colSpan={columns.length - folderAt + (rowActions || actionsHeader ? 1 : 0)}>
							<a className="monti-table-folder-link" href={folder.href}>
								<Icon icon={Folder} />
								{folder.name}
							</a>
						</td>
					</tr>
				))}
				{rows.map((row) => {
					const key = getKey(row);
					const isSelected = selected?.has(key);
					return (
						<tr key={key} data-selected={isSelected || undefined}>
							{selectable ? (
								<td className="monti-table-check">
									<Checkbox
										aria-label="이 행 고르기"
										checked={Boolean(isSelected)}
										onCheckedChange={(on) => toggle(key, on)}
									/>
								</td>
							) : null}
							{columns.map((column) => (
								<td key={column.id} data-align={column.align}>
									{column.render(row)}
								</td>
							))}
							{rowActions || actionsHeader ? <td className="monti-table-actions">{rowActions?.(row)}</td> : null}
						</tr>
					);
				})}
			</tbody>
		</table>
	);
}

export type StatusTone = "published" | "draft" | "changed";

const STATUS_LABEL: Record<StatusTone, string> = { published: "발행됨", draft: "초안", changed: "바뀜" };

/** 글 상태: 점 하나와 이름. 바뀐 글만 다홍 점이다. */
export function StatusLabel({ tone }: { tone: StatusTone }) {
	return (
		<span className="monti-status" data-tone={tone}>
			<span className="monti-status-dot" aria-hidden="true" />
			{STATUS_LABEL[tone]}
		</span>
	);
}

export interface TableEmptyProps {
	title: string;
	description?: string;
	children?: ReactNode;
}

/** 목록이 비었거나 걸러서 아무것도 안 남았을 때. */
export function TableEmpty({ title, description, children }: TableEmptyProps) {
	return (
		<div className="monti-table-empty">
			<h2 className="monti-table-empty-title">{title}</h2>
			{description ? <p className="monti-table-empty-description">{description}</p> : null}
			{children ? <div className="monti-table-empty-actions">{children}</div> : null}
		</div>
	);
}

/** 고른 행이 있을 때 아래에 뜨는 막대. */
export function BulkBar({ count, children }: { count: number; children: ReactNode }) {
	return (
		<div className="monti-bulkbar" data-monti-level="2" role="toolbar" aria-label="고른 항목 작업">
			<span className="monti-bulkbar-count">{count}개 선택</span>
			{children}
		</div>
	);
}

/** 정렬한 열의 머리: 화살표와 이름. */
export function SortHeader({ direction, children }: { direction: "asc" | "desc"; children: ReactNode }) {
	return (
		<span className="monti-sort-header">
			<Icon icon={direction === "asc" ? ArrowUp : ArrowDown} size="sm" />
			{children}
		</span>
	);
}

/** 제목 칸: 굵은 제목(링크)과 그 뒤의 흐린 덧말(슬러그). 제목이 없으면 흐린 대체 글. */
export function TitleCell({
	title,
	href,
	note,
	untitled,
}: {
	title: string;
	href: string;
	note?: string;
	untitled: string;
}) {
	return (
		<span className="monti-title-cell">
			<a href={href} className="monti-title-cell-link" data-untitled={title === "" || undefined}>
				{title === "" ? untitled : title}
			</a>
			{note ? <span className="monti-title-cell-note">{note}</span> : null}
		</span>
	);
}

/** 언어 칸: 코드들을 가운뎃점으로 잇고, 바뀐 언어에는 다홍 점, 넘치면 +n. */
export function LocaleList({
	items,
	max = 3,
}: {
	items: ReadonlyArray<{ code: string; changed?: boolean }>;
	max?: number;
}) {
	const shown = items.slice(0, max);
	return (
		<span className="monti-locale-list">
			{shown.map((item, index) => (
				<span key={item.code}>
					{index > 0 ? " · " : null}
					{item.code.toUpperCase()}
					{item.changed ? <span className="monti-locale-changed" aria-label="바뀜" role="img" /> : null}
				</span>
			))}
			{items.length > max ? ` +${items.length - max}` : null}
		</span>
	);
}

export interface SplitButtonProps {
	label: string;
	icon?: Parameters<typeof Icon>[0]["icon"];
	onClick?: () => void;
	/** 화살표 반쪽이 여는 메뉴의 항목들(MenuItem). */
	menu: ReactNode;
	menuLabel: string;
}

/** 주 동작과 그 갈래(템플릿으로 시작 등)를 한 덩어리로: 왼쪽은 바로 실행, 오른쪽 화살표는 메뉴. */
export function SplitButton({ label, icon, onClick, menu, menuLabel }: SplitButtonProps) {
	return (
		<span className="monti-split-button">
			<Button variant="primary" size="lg" onClick={onClick}>
				{icon ? <Icon icon={icon} /> : null}
				{label}
			</Button>
			<Menu
				align="end"
				trigger={
					<Button variant="primary" size="lg" iconOnly aria-label={menuLabel}>
						<Icon icon={ChevronDown} />
					</Button>
				}
			>
				{menu}
			</Menu>
		</span>
	);
}

/** 표 아래: 몇째부터 몇째 / 전체, 한 쪽의 행 수, 쪽 넘기기. */
export function TableFooter({ children }: { children: ReactNode }) {
	return <div className="monti-table-footer">{children}</div>;
}
