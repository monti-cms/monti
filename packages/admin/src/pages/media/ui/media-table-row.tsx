import { Checkbox, ContextMenu, Icon, TableCell, TableRow } from "@monti-cms/ui";
import { File as FileIcon, Film, Music } from "lucide-react";
import type { MediaItem } from "../../../data/types.ts";
import { formatBytes, mediaKindLabel } from "../../../entities/media/model/media-file.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type MediaFileMenuActions, MediaFileMenuItems, MediaFileMoreMenu, mediaFileHref } from "./media-menus.tsx";

function rowIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

/** 미디어 표의 파일 한 줄(행 클릭 열기 · 체크박스 · 미리보기 · 종류 · 크기 · 날짜 · 우클릭/`…` 메뉴). */
export function MediaFileRow({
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
	onToggleSelect: (id: string, checked: boolean) => void;
}) {
	const m = useMessages();
	const isImage = item.mime_type.startsWith("image/");
	const FallbackIcon = rowIconOf(item.mime_type);
	return (
		<ContextMenu
			trigger={
				<TableRow selected={selected || active} interactive onClick={() => fileActions.onOpenFile(item.id)}>
					<TableCell compact onClick={(event) => event.stopPropagation()}>
						<Checkbox
							checked={selected}
							aria-label={m.media.select(item.filename)}
							onCheckedChange={(checked) => onToggleSelect(item.id, Boolean(checked))}
						/>
					</TableCell>
					<TableCell grow>
						<span className="flex min-w-0 items-center gap-2.5">
							<span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-mark bg-fill text-ink-soft">
								{isImage ? (
									<img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
								) : (
									<Icon icon={FallbackIcon} size="sm" />
								)}
							</span>
							<a
								href={mediaFileHref(currentFolderId, item.id)}
								onClick={(event) => {
									event.stopPropagation();
									if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
										return;
									}
									event.preventDefault();
									fileActions.onOpenFile(item.id);
								}}
								title={item.filename}
								className="inline-flex min-h-6 min-w-0 items-center truncate rounded-mark font-semibold text-ink no-underline outline-none hover:underline focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
							>
								{item.filename}
							</a>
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
			<MediaFileMenuItems item={item} kind="context" disabled={pending} actions={fileActions} />
		</ContextMenu>
	);
}
