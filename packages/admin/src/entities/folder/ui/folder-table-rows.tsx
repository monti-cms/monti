import { ContextMenu, Icon, ItemLink, TableCell, TableRow } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import type { HTMLAttributes, Ref } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "./folder-menus.tsx";

// 폴더 줄은 체크박스 칸에 아이콘을 두고, 이름이 보이는 열 전체를 한 칸으로 차지한다.

export interface ParentFolderRowProps {
	href: string;
	parentFolderId: string | null;
	/** 체크박스 칸과 메뉴 칸 사이의 열 수. */
	columnCount: number;
	onOpenFolder: (folderId: string | null) => void;
	rowRef?: Ref<HTMLTableRowElement>;
	dropTarget?: boolean;
}

/** 하위 폴더 진입 시 표 최상단에 서는 상위 폴더 이동 행(글 목록 · 미디어 공용). */
export function ParentFolderRow({
	href,
	parentFolderId,
	columnCount,
	onOpenFolder,
	rowRef,
	dropTarget,
}: ParentFolderRowProps) {
	const m = useMessages();
	return (
		<TableRow ref={rowRef} interactive dropTarget={dropTarget} onClick={() => onOpenFolder(parentFolderId)}>
			<TableCell compact>
				<Icon icon={FolderUp} size="sm" soft />
			</TableCell>
			<TableCell colSpan={columnCount} grow>
				<ItemLink
					tone="nav"
					href={href}
					draggable={false}
					onClick={(event) => {
						event.preventDefault();
						event.stopPropagation();
						onOpenFolder(parentFolderId);
					}}
				>
					{m.list.parentFolder}
				</ItemLink>
			</TableCell>
			<TableCell compact align="end" />
		</TableRow>
	);
}

export interface SharedFolderTableRowProps {
	folder: Folder;
	href: string;
	/** 체크박스 칸과 메뉴 칸 사이의 열 수. */
	columnCount: number;
	actions: FolderMenuActions;
	rowRef?: Ref<HTMLTableRowElement>;
	dropTarget?: boolean;
	dragging?: boolean;
	rowListeners?: HTMLAttributes<HTMLTableRowElement>;
}

/** 표 상단의 직속 하위 폴더 한 줄(체크박스 없음 · `…` 및 우클릭 메뉴 통일). */
export function SharedFolderTableRow({
	folder,
	href,
	columnCount,
	actions,
	rowRef,
	dropTarget,
	dragging,
	rowListeners,
}: SharedFolderTableRowProps) {
	return (
		<ContextMenu
			trigger={
				<TableRow
					ref={rowRef}
					interactive
					dropTarget={dropTarget}
					dragging={dragging}
					onClick={() => actions.onOpenFolder(folder.id)}
					{...rowListeners}
				>
					<TableCell compact>
						<Icon icon={FolderIcon} size="sm" soft />
					</TableCell>
					<TableCell colSpan={columnCount} grow>
						<ItemLink
							href={href}
							draggable={false}
							title={folder.name}
							onClick={(event) => {
								event.preventDefault();
								event.stopPropagation();
								actions.onOpenFolder(folder.id);
							}}
						>
							{folder.name}
						</ItemLink>
					</TableCell>
					<TableCell
						compact
						align="end"
						onClick={(event) => event.stopPropagation()}
						onPointerDown={(event) => event.stopPropagation()}
					>
						<FolderMoreMenu folder={folder} actions={actions} />
					</TableCell>
				</TableRow>
			}
		>
			<FolderMenuItems folder={folder} kind="context" actions={actions} />
		</ContextMenu>
	);
}
