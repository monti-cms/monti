import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../primitives/button.tsx";
import { Checkbox } from "../primitives/choice.tsx";
import { Icon } from "../primitives/icon.tsx";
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
	...rest
}: DataTableProps<Row>) {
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
				{rowActions ? <col style={{ width: "48px" }} /> : null}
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
					{rowActions ? <th /> : null}
				</tr>
			</thead>
			<tbody>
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
							{rowActions ? <td className="monti-table-actions">{rowActions(row)}</td> : null}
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
