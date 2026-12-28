import { Checkbox, ContextMenu, Icon, ItemLink, TableCell, TableRow, Thumbnail } from "@monti-cms/ui";
import { File as FileIcon, Film, Music } from "lucide-react";
import { memo } from "react";
import type { MediaItem } from "../../../data/types.ts";
import { formatBytes, mediaKindLabel } from "../../../entities/media/model/media-file.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import {
	handleSelectableLinkClick,
	handleSelectableRowClick,
	preventShiftTextSelect,
} from "../../../shared/ui/row-select.ts";
import { type MediaFileMenuActions, MediaFileMenuItems, MediaFileMoreMenu, mediaFilePath } from "./media-menus.tsx";

function rowIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

/** 미디어 표의 파일 한 줄(행 클릭 열기 · 체크박스 · 미리보기 · 종류 · 크기 · 날짜 · 우클릭/`…` 메뉴). */
export const MediaTableRow = memo(function MediaTableRow({
	item,
	currentFolderId,
	selected,
	active,
	pending,
	fileActions,
	onToggleSelect,
}: {
	item: MediaItem;
	currentFolderId: string | null;
	selected: boolean;
	active: boolean;
	pending: boolean;
	fileActions: MediaFileMenuActions;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
}) {
	const m = useMessages();
	const hrefOf = useHrefOf();
	const isImage = item.mime_type.startsWith("image/");
	const FallbackIcon = rowIconOf(item.mime_type);
	const toggle = (checked: boolean, shiftKey: boolean) => onToggleSelect(item.id, checked, shiftKey);
	return (
		<ContextMenu
			trigger={
				<TableRow
					selected={selected || active}
					interactive
					onMouseDown={preventShiftTextSelect}
					onClick={(event) => handleSelectableRowClick(event, selected, toggle, () => fileActions.onOpenFile(item.id))}
				>
					<TableCell compact onClick={(event) => event.stopPropagation()}>
						<Checkbox
							checked={selected}
							aria-label={m.media.select(item.filename)}
							onToggle={(checked, { shiftKey }) => toggle(checked, shiftKey)}
						/>
					</TableCell>
					<TableCell grow>
						<span className="flex min-w-0 items-center gap-2.5">
							<Thumbnail>
								{isImage ? (
									<img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
								) : (
									<Icon icon={FallbackIcon} size="sm" />
								)}
							</Thumbnail>
							<ItemLink
								href={hrefOf(mediaFilePath(currentFolderId, item.id))}
								onClick={(event) =>
									handleSelectableLinkClick(event, selected, toggle, () => fileActions.onOpenFile(item.id))
								}
								title={item.filename}
							>
								{item.filename}
							</ItemLink>
						</span>
					</TableCell>
					<TableCell>
						<span className="text-ink-soft">{mediaKindLabel(item.mime_type)}</span>
					</TableCell>
					<TableCell align="end">
						<span className="text-ink-soft tabular-nums">{formatBytes(item.size)}</span>
					</TableCell>
					<TableCell align="end">
						<span className="text-ink-soft tabular-nums">{m.format.date(item.created_at)}</span>
					</TableCell>
					<TableCell compact align="end" onClick={(event) => event.stopPropagation()}>
						<MediaFileMoreMenu item={item} actions={fileActions} disabled={pending} />
					</TableCell>
				</TableRow>
			}
		>
			<RowContextMenu
				selected={selected}
				single={<MediaFileMenuItems item={item} kind="context" disabled={pending} actions={fileActions} />}
			/>
		</ContextMenu>
	);
});
