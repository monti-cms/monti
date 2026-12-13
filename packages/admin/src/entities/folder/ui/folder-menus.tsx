import { Button, ContextMenuItem, ContextMenuSeparator, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { FolderInput, FolderOpen, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface FolderMenuActions {
	onOpenFolder: (folderId: string) => void;
	onRenameFolder: (folder: Folder) => void;
	onMoveFolder: (folder: Folder) => void;
	onTrashFolder: (folder: Folder) => void;
}

/** 폴더 행·타일의 `Menu` 또는 `ContextMenu` 공통 항목(글 목록 · 미디어 공용). */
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
				<span>{m.list.open}</span>
			</Item>
			<Item onClick={() => actions.onRenameFolder(folder)}>
				<Icon icon={Pencil} size="sm" />
				<span>{m.list.renameFolder}</span>
			</Item>
			<Item onClick={() => actions.onMoveFolder(folder)}>
				<Icon icon={FolderInput} size="sm" />
				<span>{m.list.bulk.move}</span>
			</Item>
			<Separator />
			<Item danger onClick={() => actions.onTrashFolder(folder)}>
				<Icon icon={Trash2} size="sm" />
				<span>{m.list.toTrash}</span>
			</Item>
		</>
	);
}

/** 폴더 행·타일 우측의 `…` 더보기 드롭다운 메뉴(글 목록 · 미디어 공용). */
export function FolderMoreMenu({
	folder,
	actions,
	size = "sm",
}: {
	folder: Folder;
	actions: FolderMenuActions;
	size?: "xs" | "sm";
}) {
	const m = useMessages();
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size={size} iconOnly aria-label={`${folder.name} ${m.list.more}`}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<FolderMenuItems folder={folder} kind="menu" actions={actions} />
		</Menu>
	);
}
