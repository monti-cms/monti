import { ContextMenu, Icon } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import type { HTMLAttributes, ReactNode, Ref } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { FolderCollapseButton } from "./folder-collapse-toggle.tsx";
import { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "./folder-menus.tsx";
import type { FolderCollapseToggleState, FolderListing } from "./use-folder-collapse.ts";

const LINK =
	"rounded-mark font-medium text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24";

/** 끌어 옮기는 화면(글 목록)이 타일에 다는 것: 끌기 · 놓기 대상 등록과 그 상태. */
interface TileDrag {
	tileRef?: Ref<HTMLElement>;
	listeners?: HTMLAttributes<HTMLElement>;
	dropTarget?: boolean;
	dragging?: boolean;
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
		<article
			ref={tileRef}
			data-slot="folder-parent-tile"
			data-drop-target={dropTarget || undefined}
			className="state-layer relative flex h-11 w-full min-w-0 items-center gap-2.5 rounded-control border border-line border-dashed bg-transparent px-3.5 text-ink-soft hover:border-line-strong hover:text-ink data-[drop-target]:border-focus data-[drop-target]:border-solid data-[drop-target]:bg-selected"
		>
			<Icon icon={FolderUp} size="sm" />
			<a
				href={href}
				draggable={false}
				onClick={(event) => {
					event.preventDefault();
					onOpen();
				}}
				className={`text-current ${LINK}`}
			>
				{m.list.parentFolder}
			</a>
		</article>
	);
}

/** 폴더 타일 하나. 메뉴 동작이 있으면 `…` 버튼과 우클릭 메뉴가 붙고, 없으면(미디어 피커) 열기만 한다. */
export function FolderTile({
	folder,
	href,
	onOpen,
	menuActions,
	tileRef,
	listeners,
	dropTarget,
	dragging,
}: { folder: Folder; href: string; onOpen: () => void; menuActions?: FolderMenuActions } & TileDrag) {
	const tile = (
		<article
			ref={tileRef}
			data-slot="folder-tile"
			data-drop-target={dropTarget || undefined}
			data-dragging={dragging || undefined}
			className="group/tile state-layer relative flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-control border border-line bg-fill ps-3.5 pe-2 transition-[--state-layer,border-color,background-color,box-shadow,opacity] duration-150 data-[drop-target]:border-focus data-[popup-open]:border-primary data-[drop-target]:bg-selected data-[popup-open]:bg-selected data-[dragging]:opacity-40 data-[popup-open]:ring-2 data-[popup-open]:ring-primary/20"
			{...listeners}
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
					className={`truncate text-ink after:z-0 ${LINK}`}
				>
					{folder.name}
				</a>
			</span>
			{menuActions ? (
				// `…`를 누르는 것이 끌기로 시작하지 않게 누름을 여기서 멈춘다.
				<span
					onPointerDown={(event) => event.stopPropagation()}
					className="relative z-10 opacity-0 transition-opacity duration-150 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100"
				>
					<FolderMoreMenu folder={folder} actions={menuActions} />
				</span>
			) : null}
		</article>
	);
	if (!menuActions) return tile;
	return (
		<ContextMenu trigger={tile}>
			<FolderMenuItems folder={folder} kind="context" actions={menuActions} />
		</ContextMenu>
	);
}

/** 그리드 · 시트 · 피커 공용 폴더 선반 격자. 접을 폴더가 있으면 마지막 칸에 `모두 보기`/`접기`가 선다. */
export function FolderShelfGrid({ toggle, children }: { toggle?: FolderCollapseToggleState; children: ReactNode }) {
	return (
		<div
			data-slot="folder-shelf"
			className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-2.5"
		>
			{children}
			{toggle ? (
				<div data-slot="folder-shelf-toggle" className="flex h-11 min-w-0 items-center">
					<FolderCollapseButton toggle={toggle} />
				</div>
			) : null}
		</div>
	);
}

export interface FolderShelfProps {
	listing: FolderListing;
	folderHref: (folderId: string | null) => string;
	actions: { onOpenFolder: (folderId: string) => void; onOpenParent: (folderId: string | null) => void };
	/** 폴더를 고치고 지우는 메뉴. 없으면(미디어 피커) 폴더를 열기만 한다. */
	menuActions?: FolderMenuActions;
}

/** 그리드 보기 1쪽 상단의 직속 하위 폴더 선반(상위 폴더 타일 + 폴더 타일 + 접기 토글). */
export function FolderShelf({ listing, folderHref, actions, menuActions }: FolderShelfProps) {
	const { inSubfolder, parentFolderId, folders, toggle } = listing;
	if (!inSubfolder && folders.length === 0) return null;
	return (
		<FolderShelfGrid toggle={toggle}>
			{inSubfolder ? (
				<ParentFolderTile href={folderHref(parentFolderId)} onOpen={() => actions.onOpenParent(parentFolderId)} />
			) : null}
			{folders.map((folder) => (
				<FolderTile
					key={folder.id}
					folder={folder}
					href={folderHref(folder.id)}
					onOpen={() => actions.onOpenFolder(folder.id)}
					menuActions={menuActions}
				/>
			))}
		</FolderShelfGrid>
	);
}
