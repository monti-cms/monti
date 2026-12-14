import { ContextMenu, Icon } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { folderHref, useFolderDragAndDrop, useFolderDroppable } from "./list-dnd.tsx";
import { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "./list-menus.tsx";

function ParentFolderTile({
	collection,
	parentFolderId,
	onSelectFolder,
}: {
	collection: string;
	parentFolderId: string | null;
	onSelectFolder: (folderId: string | null) => void;
}) {
	const m = useMessages();
	const { setNodeRef, isOver } = useFolderDroppable("__parent__", parentFolderId);
	const href = folderHref(collection, parentFolderId);
	return (
		<article
			ref={setNodeRef}
			data-slot="sheet-parent-tile"
			data-drop-target={isOver || undefined}
			className="relative flex h-11 w-full min-w-0 items-center gap-2.5 rounded-control border border-line border-dashed bg-transparent px-3.5 text-ink-soft transition-colors hover:border-line-strong hover:bg-hover hover:text-ink data-[drop-target]:border-focus data-[drop-target]:border-solid data-[drop-target]:bg-selected"
		>
			<Icon icon={FolderUp} size="sm" />
			<a
				href={href}
				draggable={false}
				onClick={(event) => {
					event.preventDefault();
					onSelectFolder(parentFolderId);
				}}
				className="rounded-mark font-medium text-current text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
			>
				{m.list.parentFolder}
			</a>
		</article>
	);
}

function FolderSheetTile({
	collection,
	folder,
	actions,
}: {
	collection: string;
	folder: Folder;
	actions: FolderMenuActions;
}) {
	const { setNodeRef, listeners, isOver, isDragging, suppressClick } = useFolderDragAndDrop(folder);
	return (
		<ContextMenu
			trigger={
				<article
					ref={setNodeRef}
					data-slot="sheet-folder-tile"
					data-drop-target={isOver || undefined}
					data-dragging={isDragging || undefined}
					className="group/tile relative flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-control border border-line bg-fill ps-3.5 pe-2 transition-[border-color,background-color,box-shadow,opacity] duration-150 hover:bg-fill-hover data-[drop-target]:border-focus data-[popup-open]:border-primary data-[drop-target]:bg-selected data-[popup-open]:bg-selected data-[dragging]:opacity-40 data-[popup-open]:ring-2 data-[popup-open]:ring-primary/20"
					{...listeners}
				>
					<span className="flex min-w-0 items-center gap-2.5">
						<span className="shrink-0 text-ink-soft">
							<Icon icon={FolderIcon} size="sm" />
						</span>
						<a
							href={folderHref(collection, folder.id)}
							draggable={false}
							onClick={(event) => {
								event.preventDefault();
								if (!suppressClick()) actions.onOpenFolder(folder.id);
							}}
							title={folder.name}
							className="truncate rounded-mark font-medium text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
						>
							{folder.name}
						</a>
					</span>
					<span
						onPointerDown={(event) => event.stopPropagation()}
						className="relative z-10 opacity-0 transition-opacity duration-150 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100"
					>
						<FolderMoreMenu folder={folder} actions={actions} />
					</span>
				</article>
			}
		>
			<FolderMenuItems folder={folder} kind="context" actions={actions} />
		</ContextMenu>
	);
}

/** 글 시트 보기 상단의 직속 하위 폴더 격자 선반(`@dnd-kit` 드래그·드롭 지원). */
export function ListSheetFolderShelf({
	collection,
	inSubfolder,
	parentFolderId,
	folders,
	folderActions,
	onSelectFolder,
}: {
	collection: string;
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	folderActions: FolderMenuActions;
	onSelectFolder: (folderId: string | null) => void;
}) {
	if (!inSubfolder && folders.length === 0) return null;
	return (
		<div
			data-slot="sheet-folder-shelf"
			className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-2.5"
		>
			{inSubfolder ? (
				<ParentFolderTile collection={collection} parentFolderId={parentFolderId} onSelectFolder={onSelectFolder} />
			) : null}
			{folders.map((folder) => (
				<FolderSheetTile key={folder.id} collection={collection} folder={folder} actions={folderActions} />
			))}
		</div>
	);
}
