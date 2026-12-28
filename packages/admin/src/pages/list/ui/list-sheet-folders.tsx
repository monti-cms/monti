import { memo } from "react";
import type { Folder } from "../../../data/types.ts";
import type { FolderListing } from "../../../entities/folder/model/shelf.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import {
	FolderShelfTiles,
	FolderTile,
	type FolderTileSelect,
	ParentFolderTile,
} from "../../../entities/folder/ui/folder-shelf.tsx";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import { folderPath, useFolderDragAndDrop, useFolderDroppable } from "./list-dnd.tsx";

function DroppableParentTile({
	collection,
	parentFolderId,
	onSelectFolder,
}: {
	collection: string;
	parentFolderId: string | null;
	onSelectFolder: (folderId: string | null) => void;
}) {
	const hrefOf = useHrefOf();
	const { setNodeRef, isOver } = useFolderDroppable("__parent__", parentFolderId);
	return (
		<ParentFolderTile
			href={hrefOf(folderPath(collection, parentFolderId))}
			onOpen={() => onSelectFolder(parentFolderId)}
			tileRef={setNodeRef}
			dropTarget={isOver}
		/>
	);
}

const DraggableFolderTile = memo(function DraggableFolderTile({
	collection,
	folder,
	actions,
	...select
}: {
	collection: string;
	folder: Folder;
	actions: FolderMenuActions;
} & FolderTileSelect) {
	const hrefOf = useHrefOf();
	const { setNodeRef, listeners, isOver, isDragging } = useFolderDragAndDrop(folder);
	return (
		<FolderTile
			folder={folder}
			href={hrefOf(folderPath(collection, folder.id))}
			onOpen={actions.onOpenFolder}
			menuActions={actions}
			{...select}
			tileRef={setNodeRef}
			listeners={listeners}
			dropTarget={isOver}
			dragging={isDragging}
		/>
	);
});

/** 글 시트 보기 상단의 공용 폴더 선반에 `@dnd-kit` 끌기 · 놓기를 단다. */
export function ListSheetFolderShelf({
	collection,
	listing,
	folderActions,
	selectedIds,
	onToggleSelect,
	onSelectFolder,
}: {
	collection: string;
	listing: FolderListing;
	folderActions: FolderMenuActions;
	selectedIds: ReadonlySet<string>;
	onToggleSelect: FolderTileSelect["onToggleSelect"];
	onSelectFolder: (folderId: string | null) => void;
}) {
	return (
		<FolderShelfTiles
			listing={listing}
			renderParent={(parentFolderId) => (
				<DroppableParentTile collection={collection} parentFolderId={parentFolderId} onSelectFolder={onSelectFolder} />
			)}
			renderFolder={(folder) => (
				<DraggableFolderTile
					key={folder.id}
					collection={collection}
					folder={folder}
					actions={folderActions}
					selected={selectedIds.has(folder.id)}
					anySelected={selectedIds.size > 0}
					onToggleSelect={onToggleSelect}
				/>
			)}
		/>
	);
}
