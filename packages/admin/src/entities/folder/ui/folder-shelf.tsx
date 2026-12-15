import { ContextMenu, Icon } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "./folder-menus.tsx";

export interface FolderShelfProps {
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	folderHref: (folderId: string | null) => string;
	actions: { onOpenFolder: (folderId: string) => void; onOpenParent: (folderId: string | null) => void };
	/** 폴더를 고치고 지우는 메뉴. 없으면(미디어 피커) 폴더를 열기만 한다. */
	menuActions?: FolderMenuActions;
}

function FolderTile({
	folder,
	href,
	onOpen,
	moreMenu,
	...trigger
}: {
	folder: Folder;
	href: string;
	onOpen: () => void;
	moreMenu?: ReactNode;
} & ComponentProps<"article">) {
	return (
		<article
			data-slot="media-folder-tile"
			className="group/tile state-layer relative flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-control border border-line bg-fill ps-3.5 pe-2 transition-[--state-layer,border-color,background-color,box-shadow] duration-150 data-[popup-open]:border-primary data-[popup-open]:bg-selected data-[popup-open]:ring-2 data-[popup-open]:ring-primary/20"
			{...trigger}
		>
			<span className="flex min-w-0 items-center gap-2.5">
				<span className="shrink-0 text-ink-soft">
					<Icon icon={FolderIcon} size="sm" />
				</span>
				<a
					href={href}
					draggable={false}
					onClick={(event) => {
						event.preventDefault();
						onOpen();
					}}
					title={folder.name}
					className="truncate rounded-mark font-medium text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
				>
					{folder.name}
				</a>
			</span>
			{moreMenu ? (
				<span className="relative z-10 opacity-0 transition-opacity duration-150 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100">
					{moreMenu}
				</span>
			) : null}
		</article>
	);
}

/** 그리드/시트 보기 1쪽 상단의 직속 하위 폴더 선반(상위 폴더 타일 + 폴더 타일). */
export function FolderShelf({
	inSubfolder,
	parentFolderId,
	folders,
	folderHref,
	actions,
	menuActions,
}: FolderShelfProps) {
	const m = useMessages();
	if (!inSubfolder && folders.length === 0) return null;

	return (
		<div
			data-slot="media-folder-shelf"
			className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-2.5"
		>
			{inSubfolder ? (
				<article
					data-slot="media-parent-tile"
					className="state-layer relative flex h-11 w-full min-w-0 items-center gap-2.5 rounded-control border border-line border-dashed bg-transparent px-3.5 text-ink-soft hover:border-line-strong hover:text-ink"
				>
					<Icon icon={FolderUp} size="sm" />
					<a
						href={folderHref(parentFolderId)}
						draggable={false}
						onClick={(event) => {
							event.preventDefault();
							actions.onOpenParent(parentFolderId);
						}}
						className="rounded-mark font-medium text-current text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
					>
						{m.list.parentFolder}
					</a>
				</article>
			) : null}

			{folders.map((folder) => {
				const tile = { folder, href: folderHref(folder.id), onOpen: () => actions.onOpenFolder(folder.id) };
				if (!menuActions) return <FolderTile key={folder.id} {...tile} />;
				return (
					<ContextMenu
						key={folder.id}
						trigger={<FolderTile {...tile} moreMenu={<FolderMoreMenu folder={folder} actions={menuActions} />} />}
					>
						<FolderMenuItems folder={folder} kind="context" actions={menuActions} />
					</ContextMenu>
				);
			})}
		</div>
	);
}
