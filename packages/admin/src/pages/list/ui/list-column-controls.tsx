import { Button, CountBadge, Divider, Icon, Popover, PopoverItem } from "@monti-cms/ui";
import { ArrowDown, ArrowUp, Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ActiveFilterChip } from "../../../shared/ui/data-table.tsx";
import type { ColumnDef } from "../model/columns.ts";
import type { RowStatus } from "../model/rows.ts";
import { FieldFilterOptions, type FilterOption, StatusFilterOptions } from "./list-filter-options.tsx";

export interface ColumnFilterPopoverProps {
	column: ColumnDef;
	isMultilingual: boolean;
	statusValue: readonly RowStatus[];
	fieldValues: readonly string[];
	options: readonly FilterOption[];
	isSorted?: boolean;
	sortOrder?: "asc" | "desc";
	onSortSelect?: (key: string, order: "asc" | "desc" | null) => void;
	onStatusChange: (next: RowStatus[]) => void;
	onFieldChange: (key: string, values: string[]) => void;
}

/** 활성 열 필터들로부터 표 위 칩 바에 표시할 칩 목록(선택된 모든 값 포함)을 조립한다. */
export function buildActiveFilterChips({
	columns,
	statusFilter,
	fieldFilters,
	filterOptions,
	statusLabels,
	filterRemoveLabel,
	onClearStatus,
	onClearField,
}: {
	columns: readonly ColumnDef[];
	statusFilter: readonly RowStatus[];
	fieldFilters: Record<string, readonly string[]>;
	filterOptions: Record<string, readonly FilterOption[]>;
	statusLabels: Record<RowStatus, string>;
	filterRemoveLabel: (label: string) => string;
	onClearStatus: () => void;
	onClearField: (key: string) => void;
}): ActiveFilterChip[] {
	const chips: ActiveFilterChip[] = [];
	for (const col of columns) {
		if (!col.filterable) continue;
		if (col.kind === "status" && statusFilter.length > 0) {
			chips.push({
				id: col.key,
				label: col.label,
				value: statusFilter.map((state) => statusLabels[state]).join(", "),
				removeLabel: filterRemoveLabel(col.label),
				onRemove: onClearStatus,
			});
			continue;
		}
		const values = fieldFilters[col.key];
		if (!values || values.length === 0) continue;
		const options = filterOptions[col.key] ?? [];
		const labels = values.map((val) => options.find((opt) => opt.value === val)?.label ?? val);
		chips.push({
			id: col.key,
			label: col.label,
			value: labels.join(", "),
			removeLabel: filterRemoveLabel(col.label),
			onRemove: () => onClearField(col.key),
		});
	}
	return chips;
}

/** 열 헤더 필터 팝오버(`상태` · `relation` · `select` · `boolean`). 표 머리는 깔끔하게 유지하고 선택 값은 표 위 필터 바에 표시한다. */
export function ColumnFilterPopover({
	column,
	isMultilingual,
	statusValue,
	fieldValues,
	options,
	isSorted = false,
	sortOrder = "desc",
	onSortSelect,
	onStatusChange,
	onFieldChange,
}: ColumnFilterPopoverProps) {
	const m = useMessages();
	const [open, setOpen] = useState(false);

	const isStatus = column.kind === "status";
	const activeCount = isStatus ? statusValue.length : fieldValues.length;
	const showSort = column.sortable && onSortSelect !== undefined;

	const toggleOption = (val: string) => {
		if (column.many) {
			const next = fieldValues.includes(val) ? fieldValues.filter((item) => item !== val) : [...fieldValues, val];
			onFieldChange(column.key, next);
		} else {
			onFieldChange(column.key, fieldValues[0] === val ? [] : [val]);
			setOpen(false);
		}
	};

	const pickSort = (dir: "asc" | "desc") => {
		onSortSelect?.(column.key, isSorted && sortOrder === dir ? null : dir);
		setOpen(false);
	};

	return (
		<div className="inline-flex min-w-0 max-w-full items-center">
			<Popover
				open={open}
				onOpenChange={setOpen}
				align="start"
				trigger={
					<Button variant="quiet" size="xs">
						<span className={activeCount > 0 || isSorted ? "min-w-0 truncate text-ink" : "min-w-0 truncate"}>
							{column.label}
						</span>
						{isSorted ? <Icon icon={sortOrder === "asc" ? ArrowUp : ArrowDown} size="sm" /> : null}
						{activeCount > 0 ? <CountBadge>{activeCount}</CountBadge> : null}
						<Icon icon={ChevronDown} size="sm" />
					</Button>
				}
			>
				{showSort ? (
					<div className="flex flex-col gap-1.5">
						<div className="flex flex-col gap-0.5">
							<PopoverItem selected={isSorted && sortOrder === "asc"} onClick={() => pickSort("asc")}>
								<Icon icon={ArrowUp} size="sm" />
								<span className="flex-1 text-start">{m.list.sortAsc}</span>
								<span className="inline-flex w-4 shrink-0 justify-end">
									{isSorted && sortOrder === "asc" ? <Icon icon={Check} size="sm" /> : null}
								</span>
							</PopoverItem>
							<PopoverItem selected={isSorted && sortOrder === "desc"} onClick={() => pickSort("desc")}>
								<Icon icon={ArrowDown} size="sm" />
								<span className="flex-1 text-start">{m.list.sortDesc}</span>
								<span className="inline-flex w-4 shrink-0 justify-end">
									{isSorted && sortOrder === "desc" ? <Icon icon={Check} size="sm" /> : null}
								</span>
							</PopoverItem>
						</div>
						<Divider />
					</div>
				) : null}
				{isStatus ? (
					<StatusFilterOptions
						isMultilingual={isMultilingual}
						value={statusValue}
						onChange={onStatusChange}
						onReset={() => {
							onStatusChange([]);
							setOpen(false);
						}}
					/>
				) : (
					<FieldFilterOptions
						label={column.label}
						many={Boolean(column.many)}
						options={options}
						value={fieldValues}
						onToggle={toggleOption}
						onReset={() => {
							onFieldChange(column.key, []);
							setOpen(false);
						}}
					/>
				)}
			</Popover>
		</div>
	);
}
