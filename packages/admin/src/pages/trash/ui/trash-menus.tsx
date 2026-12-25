import { Button, ContextMenuItem, ContextMenuSeparator, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import type { TrashItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { SelectColumnFilter } from "../../../shared/ui/data-table.tsx";
import type { TrashKindFilter } from "../model/trash-model.ts";

const TRASH_KIND_OPTIONS: readonly TrashKindFilter[] = ["all", "entry", "folder", "media"];

export function trashKindOptionLabel(m: Messages, option: TrashKindFilter): string {
	return option === "all" ? m.trash.kindAll : m.trash.kinds[option];
}

/** 휴지통 표 `종류` 열 헤더 필터 팝오버. */
export function TrashKindColumnFilter({
	kind,
	onSelectKind,
}: {
	kind: TrashKindFilter;
	onSelectKind: (kind: TrashKindFilter) => void;
}) {
	const m = useMessages();
	return (
		<SelectColumnFilter
			label={m.trash.columns.kind}
			ariaLabel={m.trash.kindFilter}
			value={kind}
			active={kind !== "all"}
			options={TRASH_KIND_OPTIONS.map((option) => ({ value: option, label: trashKindOptionLabel(m, option) }))}
			onSelect={onSelectKind}
		/>
	);
}

export interface TrashRowMenuActions {
	onRestore: (item: TrashItem) => void;
	onDelete: (item: TrashItem) => void;
}

/** 휴지통 표 행의 `Menu` 및 우클릭 `ContextMenu` 공통 항목. */
export function TrashRowMenuItems({
	item,
	kind,
	disabled = false,
	actions,
}: {
	item: TrashItem;
	kind: "menu" | "context";
	disabled?: boolean;
	actions: TrashRowMenuActions;
}) {
	const m = useMessages();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	return (
		<>
			<Item disabled={disabled} onClick={() => actions.onRestore(item)}>
				<Icon icon={RotateCcw} size="sm" />
				<span>{m.trash.restore}</span>
			</Item>
			<Separator />
			<Item danger disabled={disabled} onClick={() => actions.onDelete(item)}>
				<Icon icon={Trash2} size="sm" />
				<span>{m.trash.remove}</span>
			</Item>
		</>
	);
}

/** 둘 이상 고른 상태에서 선택된 행을 우클릭할 때 여는 휴지통 일괄 컨텍스트 메뉴. */
export function TrashBulkContextItems({
	count,
	disabled = false,
	onBulkRestore,
	onBulkDelete,
}: {
	count: number;
	disabled?: boolean;
	onBulkRestore: () => void;
	onBulkDelete: () => void;
}) {
	const m = useMessages();
	return (
		<>
			<ContextMenuItem disabled={disabled} onClick={onBulkRestore}>
				<Icon icon={RotateCcw} size="sm" />
				<span>{m.trash.restoreCount(count)}</span>
			</ContextMenuItem>
			<ContextMenuSeparator />
			<ContextMenuItem danger disabled={disabled} onClick={onBulkDelete}>
				<Icon icon={Trash2} size="sm" />
				<span>{m.trash.removeCount(count)}</span>
			</ContextMenuItem>
		</>
	);
}

/** 휴지통 표 행 우측의 `…` 더보기 드롭다운 메뉴. */
export function TrashRowMoreMenu({
	item,
	label,
	actions,
	disabled = false,
}: {
	item: TrashItem;
	label: string;
	actions: TrashRowMenuActions;
	disabled?: boolean;
}) {
	const m = useMessages();
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size="sm" iconOnly aria-label={m.trash.more(label)}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<TrashRowMenuItems item={item} kind="menu" disabled={disabled} actions={actions} />
		</Menu>
	);
}
