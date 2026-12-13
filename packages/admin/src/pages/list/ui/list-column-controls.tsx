import { Button, Checkbox, Icon, Popover, PopoverItem, StatusDot } from "@monti-cms/ui";
import { ArrowDown, ArrowUp, Check, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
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
			<PopoverItem selected={value === undefined} onClick={() => onChange(undefined)}>
				<span className="flex-1 text-start">{m.list.filterAll}</span>
				<span className="inline-flex w-4 shrink-0 justify-end">
					{value === undefined ? <Icon icon={Check} size="sm" /> : null}
				</span>
			</PopoverItem>
			{states.map((state) => (
				<PopoverItem key={state} selected={value === state} onClick={() => onChange(state)}>
					<span className="flex flex-1 items-center">
						<StatusDot status={state} label={m.list.statusLabels[state]} />
					</span>
					<span className="inline-flex w-4 shrink-0 justify-end">
						{value === state ? <Icon icon={Check} size="sm" /> : null}
					</span>
				</PopoverItem>
			))}
		</div>
	);
}

/** 열 헤더 필터 팝오버(`상태` · `relation` · `select` · `boolean`). 활성 시 칩과 `×` 해제 버튼을 표시한다. */
export function ColumnFilterPopover({
	column,
	isMultilingual,
	statusValue,
	fieldValues,
	options,
	onStatusChange,
	onFieldChange,
}: ColumnFilterPopoverProps) {
	const m = useMessages();
	const [open, setOpen] = useState(false);

	const isStatus = column.kind === "status";
	const activeLabel = isStatus
		? statusValue
			? m.list.statusLabels[statusValue]
			: undefined
		: fieldValues.length > 0
			? fieldValues
					.map((val) => options.find((opt) => opt.value === val)?.label ?? val)
					.slice(0, 2)
					.join(", ")
			: undefined;

	const clear = () => {
		if (isStatus) onStatusChange(undefined);
		else onFieldChange(column.key, []);
	};

	const toggleOption = (val: string) => {
		if (column.many) {
			const next = fieldValues.includes(val) ? fieldValues.filter((item) => item !== val) : [...fieldValues, val];
			onFieldChange(column.key, next);
		} else {
			onFieldChange(column.key, fieldValues[0] === val ? [] : [val]);
			setOpen(false);
		}
	};

	return (
		<div
			className={
				isStatus ? "-ms-2 inline-flex min-w-24 items-center gap-0.5" : "-ms-2 inline-flex items-center gap-0.5"
			}
		>
			<Popover
				open={open}
				onOpenChange={setOpen}
				align="start"
				trigger={
					<Button variant={activeLabel ? "secondary" : "quiet"} size="xs">
						{activeLabel ? (
							isStatus ? (
								<span>{activeLabel}</span>
							) : (
								<>
									<span className="text-muted">{column.label}</span>
									<span>·</span>
									<span>{activeLabel}</span>
								</>
							)
						) : (
							<>
								<span>{column.label}</span>
								<Icon icon={ChevronDown} size="sm" />
							</>
						)}
					</Button>
				}
			>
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
						<PopoverItem
							selected={fieldValues.length === 0}
							onClick={() => {
								onFieldChange(column.key, []);
								setOpen(false);
							}}
						>
							<span className="flex-1 text-start">{m.list.filterAll}</span>
							<span className="inline-flex w-4 shrink-0 justify-end">
								{fieldValues.length === 0 ? <Icon icon={Check} size="sm" /> : null}
							</span>
						</PopoverItem>
						{options.map((opt) => {
							const selected = fieldValues.includes(opt.value);
							return (
								<PopoverItem key={opt.value} selected={selected} onClick={() => toggleOption(opt.value)}>
									<span className="flex-1 truncate text-start">{opt.label}</span>
									<span className="inline-flex w-4 shrink-0 justify-end">
										{selected ? <Icon icon={Check} size="sm" /> : null}
									</span>
								</PopoverItem>
							);
						})}
					</div>
				)}
			</Popover>
			{activeLabel ? (
				<Button variant="quiet" size="xs" iconOnly aria-label={m.list.filterRemove(column.label)} onClick={clear}>
					<Icon icon={X} size="sm" />
				</Button>
			) : null}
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
				<Button variant="quiet" size="xs" iconOnly title={m.list.columnsButton} aria-label={m.list.columnsButton}>
					<Icon icon={SlidersHorizontal} size="sm" />
				</Button>
			}
		>
			<div className="flex flex-col gap-0.5">
				{ordered.map((col, index) => (
					<div
						key={col.key}
						className="flex h-8 items-center justify-between gap-3 rounded-control-sm px-1.5 hover:bg-hover"
					>
						<Checkbox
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
				<div className="flex justify-end border-divider border-t pt-2">
					<Button variant="quiet" size="sm" onClick={onReset}>
						{m.list.resetColumns}
					</Button>
				</div>
			</div>
		</Popover>
	);
}
