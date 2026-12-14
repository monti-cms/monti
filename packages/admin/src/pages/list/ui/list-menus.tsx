import { Button, ContextMenuItem, ContextMenuSeparator, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import {
	ArrowUpRight,
	Copy,
	FilePlus2,
	FolderInput,
	FolderPlus,
	MoreHorizontal,
	Plus,
	RotateCcw,
	Trash2,
	Upload,
} from "lucide-react";
import type { Entry, Template } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { RowStatus } from "../model/rows.ts";

export { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "../../../entities/folder/ui/folder-menus.tsx";

export interface EntryMenuActions {
	onOpenEntry: (entry: Entry) => void;
	onPublishEntry: (entry: Entry) => void;
	onUnpublishEntry: (entry: Entry) => void;
	onDuplicateEntry: (entry: Entry) => void;
	onMoveEntry: (entry: Entry) => void;
	onTrashEntry: (entry: Entry) => void;
}

export interface CanvasMenuActions {
	collectionLabel?: string;
	templates: readonly Template[];
	onCreateEntry: (templateId?: string) => void;
	onNewFolder: () => void;
}

/** 목록 빈 영역 우클릭 `ContextMenu` 항목(새 글 · 템플릿 · 새 폴더). */
export function CanvasContextItems({ collectionLabel, templates, onCreateEntry, onNewFolder }: CanvasMenuActions) {
	const m = useMessages();
	return (
		<>
			<ContextMenuItem onClick={() => onCreateEntry()}>
				<Icon icon={Plus} size="sm" />
				{collectionLabel ? m.list.createItem(collectionLabel) : m.list.create}
			</ContextMenuItem>
			{templates.map((tpl) => (
				<ContextMenuItem key={tpl.id} onClick={() => onCreateEntry(tpl.id)}>
					<Icon icon={FilePlus2} size="sm" />
					{m.list.fromTemplate(tpl.name)}
				</ContextMenuItem>
			))}
			<ContextMenuSeparator />
			<ContextMenuItem onClick={onNewFolder}>
				<Icon icon={FolderPlus} size="sm" />
				{m.list.newFolder}
			</ContextMenuItem>
		</>
	);
}

/** 글 행/타일의 `Menu` 또는 `ContextMenu` 항목. 미번역 글에서는 발행·발행 취소를 숨긴다. */
export function EntryMenuItems({
	entry,
	status,
	kind,
	actions,
}: {
	entry: Entry;
	status: RowStatus;
	kind: "menu" | "context";
	actions: EntryMenuActions;
}) {
	const m = useMessages();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	const canPublish = status === "draft" || status === "changed";
	const canUnpublish = status === "published" || status === "changed";
	return (
		<>
			<Item onClick={() => actions.onOpenEntry(entry)}>
				<Icon icon={ArrowUpRight} size="sm" />
				{m.list.open}
			</Item>
			{canPublish ? (
				<Item onClick={() => actions.onPublishEntry(entry)}>
					<Icon icon={Upload} size="sm" />
					{m.list.bulk.publish}
				</Item>
			) : null}
			{canUnpublish ? (
				<Item onClick={() => actions.onUnpublishEntry(entry)}>
					<Icon icon={RotateCcw} size="sm" />
					{m.list.bulk.unpublish}
				</Item>
			) : null}
			<Item onClick={() => actions.onDuplicateEntry(entry)}>
				<Icon icon={Copy} size="sm" />
				{m.list.duplicate}
			</Item>
			<Item onClick={() => actions.onMoveEntry(entry)}>
				<Icon icon={FolderInput} size="sm" />
				{m.list.bulk.move}
			</Item>
			<Separator />
			<Item danger onClick={() => actions.onTrashEntry(entry)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.toTrash}
			</Item>
		</>
	);
}

/** 글 행·타일 우측의 `…` 더보기 드롭다운 메뉴. */
export function EntryMoreMenu({
	displayTitle,
	entry,
	status,
	actions,
	size = "sm",
}: {
	displayTitle: string;
	entry: Entry;
	status: RowStatus;
	actions: EntryMenuActions;
	size?: "xs" | "sm";
}) {
	const m = useMessages();
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size={size} iconOnly aria-label={`${displayTitle} ${m.list.more}`}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<EntryMenuItems entry={entry} status={status} kind="menu" actions={actions} />
		</Menu>
	);
}
