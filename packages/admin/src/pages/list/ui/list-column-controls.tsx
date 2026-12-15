import { Button, Checkbox, Icon, Popover, PopoverItem, StatusDot } from "@monti-cms/ui";
import { ArrowDown, ArrowUp, Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ActiveFilterChip } from "../../../shared/ui/data-table.tsx";
import type { ColumnDef } from "../model/columns.ts";
import type { RowStatus } from "../model/rows.ts";

export interface FilterOption {
	value: string;
	label: string;
}

export interface ColumnFilterPopoverProps {
	column: ColumnDef;
	isMultilingual: boolean;
	statusValue?: RowStatus;
	fieldValues: readonly string[];
	options: readonly FilterOption[];
	isSorted?: boolean;
	sortOrder?: "asc" | "desc";
	onSortSelect?: (key: string, order: "asc" | "desc" | null) => void;
	onStatusChange: (next?: RowStatus) => void;
	onFieldChange: (key: string, values: string[]) => void;
}

function StatusFilterContent({
	isMultilingual,
	value,
	onChange,
}: {
	isMultilingual: boolean;
	value?: RowStatus;
	onChange: (next?: RowStatus) => void;
}) {
	const m = useMessages();
	const states: RowStatus[] = isMultilingual
		? ["draft", "changed", "published", "untranslated"]
		: ["draft", "changed", "published"];
	return (
		<div className="flex flex-col gap-0.5">
			{states.map((state) => (
				<PopoverItem
					key={state}
					selected={value === state}
					onClick={() => onChange(value === state ? undefined : state)}
				>
					<span className="flex flex-1 items-center">
						<StatusDot status={state} label={m.list.statusLabels[state]} />
					</span>
					<span className="inline-flex w-4 shrink-0 justify-end">
						{value === state ? <Icon icon={Check} size="sm" /> : null}
					</span>
				</PopoverItem>
			))}
			{value !== undefined ? (
				<div className="mt-1 flex justify-end border-line-soft border-t pt-1.5">
					<Button variant="quiet" size="xs" onClick={() => onChange(undefined)}>
						{m.list.resetColumns}
					</Button>
				</div>
			) : null}
		</div>
	);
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
	statusFilter?: RowStatus;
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
		if (col.kind === "status" && statusFilter) {
			chips.push({
				id: col.key,
				label: col.label,
				value: statusLabels[statusFilter],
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
	const activeCount = isStatus ? (statusValue ? 1 : 0) : fieldValues.length;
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
		<div className="inline-flex max-w-full items-center">
			<Popover
				open={open}
				onOpenChange={setOpen}
				align="start"
				trigger={
					<Button variant="quiet" size="xs">
						<span className={activeCount > 0 || isSorted ? "text-ink" : undefined}>{column.label}</span>
						{isSorted ? <Icon icon={sortOrder === "asc" ? ArrowUp : ArrowDown} size="sm" /> : null}
						{activeCount > 0 ? (
							<span className="rounded-full bg-fill px-1.5 font-semibold text-ink text-type-caption tabular-nums">
								{activeCount}
							</span>
						) : null}
						<Icon icon={ChevronDown} size="sm" />
					</Button>
				}
			>
				{showSort ? (
					<div className="flex flex-col gap-0.5 border-line-soft border-b pb-1.5">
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
				) : null}
				{isStatus ? (
					<StatusFilterContent
						isMultilingual={isMultilingual}
						value={statusValue}
						onChange={(next) => {
							onStatusChange(next);
							setOpen(false);
						}}
					/>
				) : (
					<div className="flex flex-col gap-0.5">
						{options.map((opt) => {
							const selected = fieldValues.includes(opt.value);
							if (column.many) {
								return (
									<div key={opt.value} className="flex h-8.5 items-center rounded-control hover:bg-hover">
										<Checkbox
											fullWidth
											label={opt.label}
											checked={selected}
											onCheckedChange={() => toggleOption(opt.value)}
										/>
									</div>
								);
							}
							return (
								<PopoverItem key={opt.value} selected={selected} onClick={() => toggleOption(opt.value)}>
									<span className="flex-1 truncate text-start">{opt.label}</span>
									<span className="inline-flex w-4 shrink-0 justify-end">
										{selected ? <Icon icon={Check} size="sm" /> : null}
									</span>
								</PopoverItem>
							);
						})}
						{fieldValues.length > 0 ? (
							<div className="mt-1 flex justify-end border-line-soft border-t pt-1.5">
								<Button
									variant="quiet"
									size="xs"
									onClick={() => {
										onFieldChange(column.key, []);
										setOpen(false);
									}}
								>
									{m.list.resetColumns}
								</Button>
							</div>
						) : null}
					</div>
				)}
			</Popover>
		</div>
	);
}

export interface ColumnsSettingsPopoverProps {
	ordered: readonly ColumnDef[];
	hidden: ReadonlySet<string>;
	onToggle: (key: string) => void;
	onMove: (key: string, direction: -1 | 1) => void;
	onReset: () => void;
}

/** 표 헤더 우측 끝의 열 보기·순서 설정 팝오버. `required` 열(제목/이름)은 숨김 토글이 비활성화된다. */
export function ColumnsSettingsPopover({ ordered, hidden, onToggle, onMove, onReset }: ColumnsSettingsPopoverProps) {
	const m = useMessages();
	return (
		<Popover
			align="end"
			title={m.list.columnsTitle}
			trigger={
				<Button variant="quiet" size="sm" iconOnly title={m.list.columnsButton} aria-label={m.list.columnsButton}>
					<Icon icon={SlidersHorizontal} size="sm" />
				</Button>
			}
		>
			<div className="flex flex-col gap-0.5">
				{ordered.map((col, index) => (
					<div
						key={col.key}
						className="flex h-8.5 items-center justify-between gap-1 rounded-control pe-1 hover:bg-hover"
					>
						<Checkbox
							fullWidth
							label={col.label}
							checked={!hidden.has(col.key)}
							disabled={Boolean(col.required)}
							onCheckedChange={() => onToggle(col.key)}
						/>
						<div className="flex items-center gap-0.5">
							<Button
								variant="quiet"
								size="xs"
								iconOnly
								disabled={index === 0}
								aria-label={m.list.moveColumnUp(col.label)}
								onClick={() => onMove(col.key, -1)}
							>
								<Icon icon={ArrowUp} size="sm" />
							</Button>
							<Button
								variant="quiet"
								size="xs"
								iconOnly
								disabled={index === ordered.length - 1}
								aria-label={m.list.moveColumnDown(col.label)}
								onClick={() => onMove(col.key, 1)}
							>
								<Icon icon={ArrowDown} size="sm" />
							</Button>
						</div>
					</div>
				))}
				<div className="flex justify-end border-line-soft border-t pt-2">
					<Button variant="quiet" size="sm" onClick={onReset}>
						{m.list.resetColumns}
					</Button>
				</div>
			</div>
		</Popover>
	);
}
