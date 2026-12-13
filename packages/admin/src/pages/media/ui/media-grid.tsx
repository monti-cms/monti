import {
	Button,
	Checkbox,
	ContextMenu,
	ContextMenuItem,
	ContextMenuSeparator,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
} from "@monti-cms/ui";
import { File as FileIcon, Film, FolderInput, FolderPlus, MoreHorizontal, Music, Trash2, Upload } from "lucide-react";
import { type DragEvent, useState } from "react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { mediaMetaText } from "../model/media-model.ts";
import { type MediaFolderActions, MediaFolderShelf } from "./media-folder-shelf.tsx";

export interface MediaGridProps {
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	items: readonly MediaItem[];
	activeFileId?: string;
	selectedIds: ReadonlySet<string>;
	showDropTile: boolean;
	folderActions: MediaFolderActions;
	onCreateFolder: () => void;
	onOpenFile: (id: string) => void;
	onToggleSelect: (id: string, checked: boolean) => void;
	onMoveFile: (item: MediaItem) => void;
	onTrashFile: (item: MediaItem) => void;
	onUploadFiles: (files: readonly File[]) => void;
}

function fileIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

function MediaFileMenuItems({
	item,
	kind,
	onMoveFile,
	onTrashFile,
}: {
	item: MediaItem;
	kind: "menu" | "context";
	onMoveFile: (item: MediaItem) => void;
	onTrashFile: (item: MediaItem) => void;
}) {
	const m = useMessages();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Sep = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	return (
		<>
			<Item onClick={() => onMoveFile(item)}>
				<Icon icon={FolderInput} size="sm" />
				<span>{m.list.bulk.move}</span>
			</Item>
			<Sep />
			<Item danger onClick={() => onTrashFile(item)}>
				<Icon icon={Trash2} size="sm" />
				<span>{m.media.remove}</span>
			</Item>
		</>
	);
}

/** 미디어 그리드 보기: 상단 폴더 선반 + 파일 타일 격자 + 드롭 업로드 타일 + 빈 영역 우클릭 `새 폴더`. */
export function MediaGrid({
	inSubfolder,
	parentFolderId,
	folders,
	items,
	activeFileId,
	selectedIds,
	showDropTile,
	folderActions,
	onCreateFolder,
	onOpenFile,
	onToggleSelect,
	onMoveFile,
	onTrashFile,
	onUploadFiles,
}: MediaGridProps) {
	const m = useMessages();
	const [dragOver, setDragOver] = useState(false);
	const anySelected = selectedIds.size > 0;

	const handleDrop = (event: DragEvent<HTMLElement>) => {
		event.preventDefault();
		setDragOver(false);
		const dropped = event.dataTransfer?.files;
		if (dropped && dropped.length > 0) {
			onUploadFiles(Array.from(dropped));
		}
	};

	return (
		<ContextMenu
			trigger={
				<div data-slot="media-grid-canvas" className="flex min-h-60 flex-1 flex-col gap-5 pt-1">
					<MediaFolderShelf
						inSubfolder={inSubfolder}
						parentFolderId={parentFolderId}
						folders={folders}
						actions={folderActions}
					/>

					<div className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] content-start gap-x-4 gap-y-5">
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
															? "relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-ink bg-fill ring-2 ring-ink/15 transition-[transform,border-color,box-shadow] duration-150 group-hover/tile:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0"
															: "relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-fill transition-[transform,border-color,box-shadow] duration-150 group-hover/tile:-translate-y-0.5 group-hover/tile:border-control-ring group-hover/tile:shadow-1 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0"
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
														onOpenFile(item.id);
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
													<Menu
														align="end"
														trigger={
															<Button variant="quiet" size="xs" iconOnly aria-label={`${item.filename} ${m.list.more}`}>
																<Icon icon={MoreHorizontal} size="sm" />
															</Button>
														}
													>
														<MediaFileMenuItems
															item={item}
															kind="menu"
															onMoveFile={onMoveFile}
															onTrashFile={onTrashFile}
														/>
													</Menu>
												</span>
											</div>
										</article>
									}
								>
									<MediaFileMenuItems item={item} kind="context" onMoveFile={onMoveFile} onTrashFile={onTrashFile} />
								</ContextMenu>
							);
						})}

						{showDropTile ? (
							<label
								data-slot="media-drop-tile"
								data-drag-over={dragOver || undefined}
								onDragOver={(event) => {
									event.preventDefault();
									if (!dragOver) setDragOver(true);
								}}
								onDragLeave={() => setDragOver(false)}
								onDrop={handleDrop}
								className={
									dragOver
										? "flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-focus bg-primary-soft px-3 text-ink text-type-caption transition-colors has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-focus has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-focus/16"
										: "flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-border border-dashed px-3 text-muted text-type-caption transition-colors hover:border-control-ring hover:bg-hover hover:text-ink has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-focus has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-focus/16"
								}
							>
								<input
									type="file"
									multiple
									className="sr-only"
									onChange={(event) => {
										const list = event.target.files;
										if (list && list.length > 0) onUploadFiles(Array.from(list));
										event.target.value = "";
									}}
								/>
								<Icon icon={Upload} size="sm" />
								<span className="text-center font-medium">{m.media.dropHint}</span>
							</label>
						) : null}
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
