import { Checkbox, ContextMenu, Icon, ItemLink, TableCell, TableRow } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import { type HTMLAttributes, memo, type ReactNode, type Ref, type SyntheticEvent } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import {
	handleSelectableLinkClick,
	handleSelectableRowClick,
	preventShiftTextSelect,
} from "../../../shared/ui/row-select.ts";
import { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "./folder-menus.tsx";

// 폴더 줄은 글 · 파일 줄과 같은 열을 쓴다: 체크박스 칸, 제목 열에만 아이콘과 이름, 나머지 열은 빈칸, 끝에 메뉴 칸.

interface FolderColumns {
	/** 체크박스 칸과 메뉴 칸 사이에 보이는 열(보이는 차례대로). */
	columnKeys: readonly string[];
	/** 이름을 둘 열. */
	titleKey: string;
}

const stop = (event: SyntheticEvent) => event.stopPropagation();

/** 제목 열 칸에만 `name`을 두고 나머지 열은 비운다. */
function FolderCells({ columnKeys, titleKey, name }: FolderColumns & { name: ReactNode }) {
	return columnKeys.map((key) =>
		key === titleKey ? (
			<TableCell key={key} grow>
				<span className="flex min-w-0 items-center gap-2">{name}</span>
			</TableCell>
		) : (
			<TableCell key={key} />
		),
	);
}

export interface ParentFolderRowProps extends FolderColumns {
	href: string;
	parentFolderId: string | null;
	onOpenFolder: (folderId: string | null) => void;
	rowRef?: Ref<HTMLTableRowElement>;
	dropTarget?: boolean;
}

/** 하위 폴더 진입 시 표 최상단에 서는 상위 폴더 이동 행(글 목록 · 미디어 공용). 고를 수 없어 체크박스 칸이 비어 있다. */
export function ParentFolderRow({
	href,
	parentFolderId,
	columnKeys,
	titleKey,
	onOpenFolder,
	rowRef,
	dropTarget,
}: ParentFolderRowProps) {
	const m = useMessages();
	return (
		<TableRow ref={rowRef} interactive dropTarget={dropTarget} onClick={() => onOpenFolder(parentFolderId)}>
			<TableCell compact />
			<FolderCells
				columnKeys={columnKeys}
				titleKey={titleKey}
				name={
					<>
						<Icon icon={FolderUp} size="sm" soft />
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
					</>
				}
			/>
			<TableCell compact align="end" />
		</TableRow>
	);
}

export interface SharedFolderTableRowProps extends FolderColumns {
	folder: Folder;
	href: string;
	selected: boolean;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
	actions: FolderMenuActions;
	rowRef?: Ref<HTMLTableRowElement>;
	dropTarget?: boolean;
	dragging?: boolean;
	rowListeners?: HTMLAttributes<HTMLTableRowElement>;
}

/** 표 상단의 직속 하위 폴더 한 줄(체크박스 · 제목 열의 이름 · `…` 및 우클릭 메뉴). */
export const SharedFolderTableRow = memo(function SharedFolderTableRow({
	folder,
	href,
	columnKeys,
	titleKey,
	selected,
	onToggleSelect,
	actions,
	rowRef,
	dropTarget,
	dragging,
	rowListeners,
}: SharedFolderTableRowProps) {
	const m = useMessages();
	const toggle = (checked: boolean, shiftKey: boolean) => onToggleSelect(folder.id, checked, shiftKey);
	return (
		<ContextMenu
			trigger={
				<TableRow
					ref={rowRef}
					interactive
					selected={selected}
					dropTarget={dropTarget}
					dragging={dragging}
					onMouseDown={preventShiftTextSelect}
					onClick={(event) => handleSelectableRowClick(event, selected, toggle, () => actions.onOpenFolder(folder.id))}
					{...rowListeners}
				>
					<TableCell compact onClick={stop} onPointerDown={stop}>
						<Checkbox
							checked={selected}
							aria-label={m.list.select(folder.name)}
							onToggle={(c, { shiftKey }) => toggle(c, shiftKey)}
						/>
					</TableCell>
					<FolderCells
						columnKeys={columnKeys}
						titleKey={titleKey}
						name={
							<>
								<Icon icon={FolderIcon} size="sm" soft />
								<ItemLink
									href={href}
									draggable={false}
									title={folder.name}
									onClick={(event) =>
										handleSelectableLinkClick(event, selected, toggle, () => actions.onOpenFolder(folder.id))
									}
								>
									{folder.name}
								</ItemLink>
							</>
						}
					/>
					<TableCell compact align="end" onClick={stop} onPointerDown={stop}>
						<FolderMoreMenu folder={folder} actions={actions} />
					</TableCell>
				</TableRow>
			}
		>
			<RowContextMenu
				selected={selected}
				single={<FolderMenuItems folder={folder} kind="context" actions={actions} />}
			/>
		</ContextMenu>
	);
});
