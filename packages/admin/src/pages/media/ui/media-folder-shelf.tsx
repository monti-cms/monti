import {
	Button,
	ContextMenu,
	ContextMenuItem,
	ContextMenuSeparator,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
} from "@monti-cms/ui";
import { Folder as FolderIcon, FolderInput, FolderUp, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface MediaFolderActions {
	onOpenFolder: (folderId: string | null) => void;
	onRenameFolder: (folder: Folder) => void;
	onMoveFolder: (folder: Folder) => void;
	onTrashFolder: (folder: Folder) => void;
}

export interface MediaFolderShelfProps {
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	actions: MediaFolderActions;
}

function MediaFolderMenuItems({
	folder,
	kind,
	actions,
}: {
	folder: Folder;
	kind: "menu" | "context";
	actions: MediaFolderActions;
}) {
	const m = useMessages();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Sep = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	return (
		<>
			<Item onClick={() => actions.onRenameFolder(folder)}>
				<Icon icon={Pencil} size="sm" />
				<span>{m.list.renameFolder}</span>
			</Item>
			<Item onClick={() => actions.onMoveFolder(folder)}>
				<Icon icon={FolderInput} size="sm" />
				<span>{m.list.bulk.move}</span>
			</Item>
			<Sep />
			<Item danger onClick={() => actions.onTrashFolder(folder)}>
				<Icon icon={Trash2} size="sm" />
				<span>{m.list.toTrash}</span>
			</Item>
		</>
	);
}

/** 1쪽 직속 하위 미디어 폴더 선반(상위 폴더 타일 + 폴더 타일). 그리드와 목록 보기에서 공용으로 쓴다. */
export function MediaFolderShelf({ inSubfolder, parentFolderId, folders, actions }: MediaFolderShelfProps) {
	const m = useMessages();
	if (!inSubfolder && folders.length === 0) return null;

	return (
		<div data-slot="media-folder-shelf" className="flex flex-wrap items-center gap-2.5">
			{inSubfolder ? (
				<article
					data-slot="media-parent-tile"
					className="relative flex h-11 min-w-44 max-w-60 items-center gap-2.5 rounded-xl border border-border border-dashed bg-transparent px-3.5 text-muted transition-colors hover:border-control-ring hover:bg-hover hover:text-ink"
				>
					<Icon icon={FolderUp} size="sm" />
					<a
						href={parentFolderId ? `#/media?folder=${encodeURIComponent(parentFolderId)}` : "#/media"}
						onClick={(event) => {
							event.preventDefault();
							actions.onOpenFolder(parentFolderId);
						}}
						className="rounded-sm font-medium text-current text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
					>
						{m.list.parentFolder}
					</a>
				</article>
			) : null}

			{folders.map((folder) => (
				<ContextMenu
					key={folder.id}
					trigger={
						<article
							data-slot="media-folder-tile"
							className="group/tile relative flex h-11 min-w-44 max-w-60 items-center justify-between gap-2 rounded-xl border border-border bg-fill ps-3.5 pe-2 transition-[border-color,background-color] duration-150 hover:bg-fill-hover data-[popup-open]:border-primary-soft-line data-[popup-open]:bg-primary-soft"
						>
							<span className="flex min-w-0 items-center gap-2.5">
								<span className="shrink-0 text-muted">
									<Icon icon={FolderIcon} size="sm" />
								</span>
								<a
									href={`#/media?folder=${encodeURIComponent(folder.id)}`}
									onClick={(event) => {
										event.preventDefault();
										actions.onOpenFolder(folder.id);
									}}
									title={folder.name}
									className="truncate rounded-sm font-medium text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
								>
									{folder.name}
								</a>
							</span>
							<span className="relative z-10 opacity-0 transition-opacity duration-150 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100">
								<Menu
									align="end"
									trigger={
										<Button variant="quiet" size="xs" iconOnly aria-label={`${folder.name} ${m.list.more}`}>
											<Icon icon={MoreHorizontal} size="sm" />
										</Button>
									}
								>
									<MediaFolderMenuItems folder={folder} kind="menu" actions={actions} />
								</Menu>
							</span>
						</article>
					}
				>
					<MediaFolderMenuItems folder={folder} kind="context" actions={actions} />
				</ContextMenu>
			))}
		</div>
	);
}
