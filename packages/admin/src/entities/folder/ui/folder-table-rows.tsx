import { ContextMenu, Icon, TableCell, TableRow } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import type { HTMLAttributes, Ref } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { FolderCollapseButton } from "./folder-collapse-toggle.tsx";
import { type FolderMenuActions, FolderMenuItems, FolderMoreMenu } from "./folder-menus.tsx";
import type { FolderCollapseToggleState } from "./use-folder-collapse.ts";

export interface FolderTableColumnSlot {
	key: string;
	grow?: boolean;
}

export interface ParentFolderRowProps {
	href: string;
	parentFolderId: string | null;
	columns: readonly FolderTableColumnSlot[];
	nameColIndex: number;
	onOpenFolder: (folderId: string | null) => void;
	rowRef?: Ref<HTMLTableRowElement>;
	dropTarget?: boolean;
}

/** 하위 폴더 진입 시 표 최상단에 서는 상위 폴더 이동 행(글 목록 · 미디어 공용). */
export function ParentFolderRow({
	href,
	parentFolderId,
	columns,
	nameColIndex,
	onOpenFolder,
	rowRef,
	dropTarget,
}: ParentFolderRowProps) {
	const m = useMessages();
	return (
		<TableRow ref={rowRef} interactive dropTarget={dropTarget} onClick={() => onOpenFolder(parentFolderId)}>
			<TableCell compact />
			{columns.map((col, idx) => (
				<TableCell key={col.key} grow={col.grow}>
					{idx === nameColIndex ? (
						<a
							href={href}
							draggable={false}
							onClick={(event) => {
								event.preventDefault();
								event.stopPropagation();
								onOpenFolder(parentFolderId);
							}}
							className="inline-flex min-h-6 min-w-6 max-w-full items-center gap-2 rounded-mark font-medium text-ink-soft no-underline outline-none hover:text-ink focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
						>
							<Icon icon={FolderUp} size="sm" />
							<span className="truncate">{m.list.parentFolder}</span>
						</a>
					) : null}
				</TableCell>
			))}
			<TableCell compact align="end" />
		</TableRow>
	);
}

export interface SharedFolderTableRowProps {
	folder: Folder;
	href: string;
	columns: readonly FolderTableColumnSlot[];
	nameColIndex: number;
	actions: FolderMenuActions;
	rowRef?: Ref<HTMLTableRowElement>;
	dropTarget?: boolean;
	dragging?: boolean;
	rowListeners?: HTMLAttributes<HTMLTableRowElement>;
}

/** 표 상단의 직속 하위 폴더 한 줄(체크박스 없음 · 이름/제목 열 정렬 · `…` 및 우클릭 메뉴 통일). */
export function SharedFolderTableRow({
	folder,
	href,
	columns,
	nameColIndex,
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
					<TableCell compact />
					{columns.map((col, idx) => (
						<TableCell key={col.key} grow={col.grow}>
							{idx === nameColIndex ? (
								<a
									href={href}
									draggable={false}
									onClick={(event) => {
										event.preventDefault();
										event.stopPropagation();
										actions.onOpenFolder(folder.id);
									}}
									className="inline-flex min-h-6 min-w-6 max-w-full items-center gap-2.5 rounded-mark font-semibold text-ink no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
								>
									<span className="inline-flex shrink-0 text-ink-soft">
										<Icon icon={FolderIcon} size="sm" />
									</span>
									<span className="truncate" title={folder.name}>
										{folder.name}
									</span>
								</a>
							) : null}
						</TableCell>
					))}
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

/** 접힌 폴더 행 아래의 `모두 보기`/`접기` 줄(이름/제목 열에 정렬). */
export function FolderToggleRow({
	toggle,
	columns,
	nameColIndex,
}: {
	toggle: FolderCollapseToggleState;
	columns: readonly FolderTableColumnSlot[];
	nameColIndex: number;
}) {
	return (
		<TableRow data-slot="folder-toggle-row">
			<TableCell compact />
			{columns.map((col, idx) => (
				<TableCell key={col.key} grow={col.grow}>
					{idx === nameColIndex ? <FolderCollapseButton toggle={toggle} /> : null}
				</TableCell>
			))}
			<TableCell compact align="end" />
		</TableRow>
	);
}
