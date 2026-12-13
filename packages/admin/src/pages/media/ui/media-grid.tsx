import { Checkbox, ContextMenu, ContextMenuItem, Icon } from "@monti-cms/ui";
import { File as FileIcon, Film, FolderPlus, Music } from "lucide-react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import { FolderShelf } from "../../../entities/folder/ui/folder-shelf.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { mediaMetaText } from "../model/media-model.ts";
import { type MediaFileMenuActions, MediaFileMenuItems, MediaFileMoreMenu, mediaFolderHref } from "./media-menus.tsx";

export interface MediaGridProps {
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	items: readonly MediaItem[];
	activeFileId?: string;
	selectedIds: ReadonlySet<string>;
	transitioning?: boolean;
	folderActions: FolderMenuActions & { onOpenParent: (folderId: string | null) => void };
	fileActions: MediaFileMenuActions;
	onCreateFolder: () => void;
	onToggleSelect: (id: string, checked: boolean) => void;
}

function fileIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

/** 미디어 그리드 보기: 공용 상단 폴더 선반 + 고정 상한 폭 파일 격자 + 통합 우클릭/더보기 메뉴. */
export function MediaGrid({
	inSubfolder,
	parentFolderId,
	folders,
	items,
	activeFileId,
	selectedIds,
	transitioning = false,
	folderActions,
	fileActions,
	onCreateFolder,
	onToggleSelect,
}: MediaGridProps) {
	const m = useMessages();
	const anySelected = selectedIds.size > 0;

	return (
		<ContextMenu
			trigger={
				<div
					data-slot="media-grid-canvas"
					className={`flex min-h-60 flex-1 flex-col gap-5 pt-1 ${transitioning ? "pointer-events-none opacity-60 transition-opacity" : ""}`}
				>
					<FolderShelf
						inSubfolder={inSubfolder}
						parentFolderId={parentFolderId}
						folders={folders}
						folderHref={mediaFolderHref}
						actions={folderActions}
					/>

					<div className="grid grid-cols-[repeat(auto-fill,minmax(160px,184px))] content-start gap-x-4 gap-y-5">
						{items.map((item) => {
							const selected = selectedIds.has(item.id);
							const active = activeFileId === item.id;
							const isImage = item.mime_type.startsWith("image/");
							const FallbackIcon = fileIconOf(item.mime_type);
							const meta = mediaMetaText(item);

							return (
								<ContextMenu
									key={item.id}
									trigger={
										<article
											data-slot="media-file-tile"
											data-active={active || undefined}
											data-state={selected ? "selected" : undefined}
											className="group/tile relative flex min-w-0 flex-col gap-2"
										>
											<div
												className={
													selected
														? "relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-primary bg-fill ring-2 ring-primary/20 transition-[transform,border-color,box-shadow] duration-150 group-hover/tile:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0"
														: active
															? "relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-ink bg-fill ring-2 ring-ink/15 transition-[transform,border-color,box-shadow] duration-150 group-hover/tile:-translate-y-0.5 group-data-[popup-open]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0"
															: "relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-fill transition-[transform,border-color,box-shadow] duration-150 group-hover/tile:-translate-y-0.5 group-hover/tile:border-control-ring group-hover/tile:shadow-1 group-data-[popup-open]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0"
												}
											>
												{isImage ? (
													<img src={item.url} alt="" draggable={false} className="h-full w-full object-cover" />
												) : (
													<span className="text-muted">
														<Icon icon={FallbackIcon} size="lg" />
													</span>
												)}
											</div>

											<div className="flex min-w-0 flex-col gap-0.5">
												<a
													href={`#/media?file=${encodeURIComponent(item.id)}`}
													draggable={false}
													title={item.filename}
													onClick={(event) => {
														event.preventDefault();
														fileActions.onOpenFile(item.id);
													}}
													className="truncate rounded-sm font-semibold text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
												>
													{item.filename}
												</a>
												<span className="truncate text-muted text-type-caption tabular-nums">{meta}</span>
											</div>

											<div
												className={`pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between transition-[transform,opacity] duration-150 group-hover/tile:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0 ${
													anySelected || selected
														? "opacity-100"
														: "opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100"
												}`}
											>
												<span className="pointer-events-auto inline-flex items-center justify-center rounded-md bg-surface-1/90 p-1 shadow-1 backdrop-blur-xs">
													<Checkbox
														checked={selected}
														aria-label={m.media.select(item.filename)}
														onCheckedChange={(checked) => onToggleSelect(item.id, Boolean(checked))}
													/>
												</span>
												<span className="pointer-events-auto inline-flex items-center justify-center rounded-md bg-surface-1/90 shadow-1 backdrop-blur-xs">
													<MediaFileMoreMenu item={item} actions={fileActions} size="xs" />
												</span>
											</div>
										</article>
									}
								>
									<MediaFileMenuItems item={item} kind="context" actions={fileActions} />
								</ContextMenu>
							);
						})}
					</div>
				</div>
			}
		>
			<ContextMenuItem onClick={onCreateFolder}>
				<Icon icon={FolderPlus} size="sm" />
				<span>{m.media.newFolder}</span>
			</ContextMenuItem>
		</ContextMenu>
	);
}
