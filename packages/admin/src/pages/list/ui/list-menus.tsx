import { Button, ContextMenuItem, ContextMenuSeparator, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import {
	ArrowUpRight,
	Copy,
	FilePlus2,
	FolderInput,
	FolderOpen,
	FolderPlus,
	MoreHorizontal,
	Pencil,
	Plus,
	RotateCcw,
	Trash2,
	Upload,
} from "lucide-react";
import type { Entry, Folder, Template } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { RowStatus } from "../model/rows.ts";

export interface EntryMenuActions {
	onOpenEntry: (entry: Entry) => void;
	onPublishEntry: (entry: Entry) => void;
	onUnpublishEntry: (entry: Entry) => void;
	onDuplicateEntry: (entry: Entry) => void;
	onMoveEntry: (entry: Entry) => void;
	onTrashEntry: (entry: Entry) => void;
}

export interface FolderMenuActions {
	onOpenFolder: (folderId: string) => void;
	onRenameFolder: (folder: Folder) => void;
	onMoveFolder: (folder: Folder) => void;
	onTrashFolder: (folder: Folder) => void;
}

export interface CanvasMenuActions {
	templates: readonly Template[];
	onCreateEntry: (templateId?: string) => void;
	onNewFolder: () => void;
}

/** 목록 빈 영역 우클릭 `ContextMenu` 항목(새 글 · 템플릿 · 새 폴더). */
export function CanvasContextItems({ templates, onCreateEntry, onNewFolder }: CanvasMenuActions) {
	const m = useMessages();
	return (
		<>
			<ContextMenuItem onClick={() => onCreateEntry()}>
				<Icon icon={Plus} size="sm" />
				{m.list.create}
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

/** 폴더 행/타일의 `Menu` 또는 `ContextMenu` 항목. */
export function FolderMenuItems({
	folder,
	kind,
	actions,
}: {
	folder: Folder;
	kind: "menu" | "context";
	actions: FolderMenuActions;
}) {
	const m = useMessages();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	return (
		<>
			<Item onClick={() => actions.onOpenFolder(folder.id)}>
				<Icon icon={FolderOpen} size="sm" />
				{m.list.open}
			</Item>
			<Item onClick={() => actions.onRenameFolder(folder)}>
				<Icon icon={Pencil} size="sm" />
				{m.list.renameFolder}
			</Item>
			<Item onClick={() => actions.onMoveFolder(folder)}>
				<Icon icon={FolderInput} size="sm" />
				{m.list.bulk.move}
			</Item>
			<Separator />
			<Item danger onClick={() => actions.onTrashFolder(folder)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.toTrash}
			</Item>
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

/** 폴더 행·타일 우측의 `…` 더보기 드롭다운 메뉴. */
export function FolderMoreMenu({ folder, actions }: { folder: Folder; actions: FolderMenuActions }) {
	const m = useMessages();
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size="sm" iconOnly aria-label={`${folder.name} ${m.list.more}`}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<FolderMenuItems folder={folder} kind="menu" actions={actions} />
		</Menu>
	);
}

/** 글 행·타일 우측의 `…` 더보기 드롭다운 메뉴. */
export function EntryMoreMenu({
	displayTitle,
	entry,
	status,
	actions,
}: {
	displayTitle: string;
	entry: Entry;
	status: RowStatus;
	actions: EntryMenuActions;
}) {
	const m = useMessages();
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size="sm" iconOnly aria-label={`${displayTitle} ${m.list.more}`}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<EntryMenuItems entry={entry} status={status} kind="menu" actions={actions} />
		</Menu>
	);
}
