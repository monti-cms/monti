import { CompactTile, ContextMenu, Icon, ItemLink } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import { Fragment, type HTMLAttributes, memo, type ReactNode, type Ref } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import { handleSelectableLinkClick, preventShiftTextSelect } from "../../../shared/ui/row-select.ts";
import { VirtualTiles } from "../../../shared/ui/virtual-list.tsx";
import { type FolderListing, listingRows } from "../model/shelf.ts";
import { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "./folder-menus.tsx";

/** 끌어 옮기는 화면(글 목록)이 타일에 다는 것: 끌기 · 놓기 대상 등록과 그 상태. */
interface TileDrag {
	tileRef?: Ref<HTMLElement>;
	listeners?: HTMLAttributes<HTMLElement>;
	dropTarget?: boolean;
	dragging?: boolean;
}

/** 타일을 고르는 화면(글 시트 · 미디어 그리드)이 주는 것. */
export interface FolderTileSelect {
	selected: boolean;
	/** 하나라도 골랐는지. */
	anySelected: boolean;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
}

/** 선반 맨 앞의 상위 폴더 타일(점선). 글 목록에서는 놓기 대상이다. */
export function ParentFolderTile({
	href,
	onOpen,
	tileRef,
	dropTarget,
}: { href: string; onOpen: () => void } & Pick<TileDrag, "tileRef" | "dropTarget">) {
	const m = useMessages();
	return (
		<CompactTile
			ref={tileRef}
			data-slot="folder-parent-tile"
			variant="dashed"
			dropTarget={dropTarget}
			icon={<Icon icon={FolderUp} size="sm" />}
		>
			<ItemLink
				fit="cover"
				tone="nav"
				href={href}
				draggable={false}
				onClick={(event) => {
					event.preventDefault();
					onOpen();
				}}
			>
				{m.list.parentFolder}
			</ItemLink>
		</CompactTile>
	);
}

/** 폴더 타일 하나. 메뉴 동작이 있으면 `…` 버튼과 우클릭 메뉴가, `onToggleSelect`가 있으면 고르기 상자가 붙는다. 미디어 피커에서는 열기만 한다. */
export const FolderTile = memo(function FolderTile({
	folder,
	href,
	onOpen,
	menuActions,
	selected,
	anySelected,
	onToggleSelect,
	tileRef,
	listeners,
	dropTarget,
	dragging,
}: {
	folder: Folder;
	href: string;
	onOpen: (folderId: string) => void;
	menuActions?: FolderMenuActions;
} & Partial<FolderTileSelect> &
	TileDrag) {
	const m = useMessages();
	const tile = (
		<CompactTile
			ref={tileRef}
			data-slot="folder-tile"
			dropTarget={dropTarget}
			dragging={dragging}
			icon={<Icon icon={FolderIcon} size="sm" />}
			selected={selected}
			anySelected={anySelected}
			checkboxLabel={m.list.select(folder.name)}
			onToggleSelect={onToggleSelect ? (checked, shiftKey) => onToggleSelect(folder.id, checked, shiftKey) : undefined}
			trailing={menuActions ? <FolderMoreMenu folder={folder} actions={menuActions} /> : undefined}
			{...listeners}
		>
			<ItemLink
				fit="cover"
				tone="medium"
				href={href}
				draggable={false}
				onMouseDown={onToggleSelect ? preventShiftTextSelect : undefined}
				onClick={(event) =>
					handleSelectableLinkClick(
						event,
						Boolean(selected),
						onToggleSelect ? (checked, shiftKey) => onToggleSelect(folder.id, checked, shiftKey) : undefined,
						() => onOpen(folder.id),
					)
				}
				title={folder.name}
			>
				{folder.name}
			</ItemLink>
		</CompactTile>
	);
	if (!menuActions) return tile;
	return (
		<ContextMenu trigger={tile}>
			<RowContextMenu
				selected={Boolean(selected)}
				single={<FolderMenuItems folder={folder} kind="context" actions={menuActions} />}
			/>
		</ContextMenu>
	);
});

/** 그리드 · 시트 · 피커 공용 폴더 선반 격자. */
function FolderShelfGrid({ ref, children }: { ref?: Ref<HTMLDivElement>; children: ReactNode }) {
	return (
		<div
			ref={ref}
			data-slot="folder-shelf"
			className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-2.5"
		>
			{children}
		</div>
	);
}

/** 이보다 많은 폴더는 화면 언저리의 것만 그린다. */
const SHELF_ALL_DRAWN = 24;

/** 상위 폴더 타일과 폴더 타일을 놓는 선반. 폴더가 없으면 서지 않는다. */
export function FolderShelfTiles({
	listing,
	viewport,
	renderParent,
	renderFolder,
}: {
	listing: FolderListing;
	/** `ScrollArea`가 아닌 스크롤 칸(대화창의 몸). */
	viewport?: HTMLElement | null;
	renderParent: (parentFolderId: string | null) => ReactNode;
	/** 폴더 타일 하나. `key`를 단다. */
	renderFolder: (folder: Folder) => ReactNode;
}) {
	const { inSubfolder, parentFolderId, folders } = listing;
	if (!inSubfolder && folders.length === 0) return null;
	if (folders.length <= SHELF_ALL_DRAWN) {
		return (
			<FolderShelfGrid>
				{inSubfolder ? renderParent(parentFolderId) : null}
				{folders.map(renderFolder)}
			</FolderShelfGrid>
		);
	}
	return (
		<VirtualTiles items={listingRows(listing, [])} grid={FolderShelfGrid} rowPx={54} overscan={4} viewport={viewport}>
			{(row) =>
				row.kind === "folder" ? (
					renderFolder(row.folder)
				) : (
					<Fragment key="parent">{renderParent(parentFolderId)}</Fragment>
				)
			}
		</VirtualTiles>
	);
}

export interface FolderShelfProps {
	listing: FolderListing;
	folderHref: (folderId: string | null) => string;
	actions: { onOpenFolder: (folderId: string) => void; onOpenParent: (folderId: string | null) => void };
	/** 폴더를 고치고 지우는 메뉴. 없으면(미디어 피커) 폴더를 열기만 한다. */
	menuActions?: FolderMenuActions;
	/** 폴더를 고르는 화면이면 고른 것과 고르기. */
	selection?: Pick<FolderTileSelect, "onToggleSelect"> & { selectedIds: ReadonlySet<string> };
	/** `ScrollArea`가 아닌 스크롤 칸(대화창의 몸). */
	viewport?: HTMLElement | null;
}

/** 그리드 보기 위쪽의 직속 하위 폴더 선반(상위 폴더 타일 + 폴더 타일). */
export function FolderShelf({ listing, folderHref, actions, menuActions, selection, viewport }: FolderShelfProps) {
	return (
		<FolderShelfTiles
			listing={listing}
			viewport={viewport}
			renderParent={(parentFolderId) => (
				<ParentFolderTile href={folderHref(parentFolderId)} onOpen={() => actions.onOpenParent(parentFolderId)} />
			)}
			renderFolder={(folder) => (
				<FolderTile
					key={folder.id}
					folder={folder}
					href={folderHref(folder.id)}
					onOpen={actions.onOpenFolder}
					menuActions={menuActions}
					selected={selection?.selectedIds.has(folder.id)}
					anySelected={selection && selection.selectedIds.size > 0}
					onToggleSelect={selection?.onToggleSelect}
				/>
			)}
		/>
	);
}
