import { Button, Checkbox, Divider, Icon, Popover, PopoverRow } from "@monti-cms/ui";
import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ColumnDef } from "../model/columns.ts";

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
					<PopoverRow key={col.key}>
						<Checkbox
							fullWidth
							label={col.label}
							checked={!hidden.has(col.key)}
							disabled={Boolean(col.required)}
							onCheckedChange={() => onToggle(col.key)}
						/>
						<div className="flex items-center gap-0.5 pe-1">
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
					</PopoverRow>
				))}
				<div className="flex flex-col gap-2">
					<Divider />
					<div className="flex justify-end">
						<Button variant="quiet" size="sm" onClick={onReset}>
							{m.list.resetColumns}
						</Button>
					</div>
				</div>
			</div>
		</Popover>
	);
}
