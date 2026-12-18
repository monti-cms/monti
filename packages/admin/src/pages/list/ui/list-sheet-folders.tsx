import type { Folder } from "../../../data/types.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import { FolderShelfGrid, FolderTile, ParentFolderTile } from "../../../entities/folder/ui/folder-shelf.tsx";
import type { FolderListing } from "../../../entities/folder/ui/use-folder-collapse.ts";
import { folderHref, useFolderDragAndDrop, useFolderDroppable } from "./list-dnd.tsx";

function DroppableParentTile({
	collection,
	parentFolderId,
	onSelectFolder,
}: {
	collection: string;
	parentFolderId: string | null;
	onSelectFolder: (folderId: string | null) => void;
}) {
	const { setNodeRef, isOver } = useFolderDroppable("__parent__", parentFolderId);
	return (
		<ParentFolderTile
			href={folderHref(collection, parentFolderId)}
			onOpen={() => onSelectFolder(parentFolderId)}
			tileRef={setNodeRef}
			dropTarget={isOver}
		/>
	);
}

function DraggableFolderTile({
	collection,
	folder,
	actions,
}: {
	collection: string;
	folder: Folder;
	actions: FolderMenuActions;
}) {
	const { setNodeRef, listeners, isOver, isDragging } = useFolderDragAndDrop(folder);
	return (
		<FolderTile
			folder={folder}
			href={folderHref(collection, folder.id)}
			onOpen={() => actions.onOpenFolder(folder.id)}
			menuActions={actions}
			tileRef={setNodeRef}
			listeners={listeners}
			dropTarget={isOver}
			dragging={isDragging}
		/>
	);
}

/** 글 시트 보기 상단의 공용 폴더 선반에 `@dnd-kit` 끌기 · 놓기를 단다. */
export function ListSheetFolderShelf({
	collection,
	listing,
	folderActions,
	onSelectFolder,
}: {
	collection: string;
	listing: FolderListing;
	folderActions: FolderMenuActions;
	onSelectFolder: (folderId: string | null) => void;
}) {
	const { inSubfolder, parentFolderId, folders, toggle } = listing;
	if (!inSubfolder && folders.length === 0) return null;
	return (
		<FolderShelfGrid toggle={toggle}>
			{inSubfolder ? (
				<DroppableParentTile collection={collection} parentFolderId={parentFolderId} onSelectFolder={onSelectFolder} />
			) : null}
			{folders.map((folder) => (
				<DraggableFolderTile key={folder.id} collection={collection} folder={folder} actions={folderActions} />
			))}
		</FolderShelfGrid>
	);
}
