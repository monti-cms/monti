import { Button, Checkbox, Icon, Popover } from "@monti-cms/ui";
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
					<div key={col.key} className="state-layer flex h-8.5 items-center justify-between gap-1 rounded-control pe-1">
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
