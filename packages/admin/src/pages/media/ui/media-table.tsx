import {
	Button,
	Checkbox,
	ContextMenu,
	ContextMenuItem,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/ui";
import { File as FileIcon, Film, FolderInput, FolderPlus, MoreHorizontal, Music, Trash2 } from "lucide-react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { formatBytes, mediaKindLabel } from "../model/media-model.ts";
import { type MediaFolderActions, MediaFolderShelf } from "./media-folder-shelf.tsx";

export interface MediaTableProps {
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	items: readonly MediaItem[];
	activeFileId?: string;
	selectedIds: ReadonlySet<string>;
	folderActions: MediaFolderActions;
	onCreateFolder: () => void;
	onOpenFile: (id: string) => void;
	onToggleSelect: (id: string, checked: boolean) => void;
	onToggleSelectAll: (checked: boolean) => void;
	onMoveFile: (item: MediaItem) => void;
	onTrashFile: (item: MediaItem) => void;
}

function rowIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

/** 미디어 목록(표) 보기: 1쪽 폴더 선반 + 파일 표(체크박스 · 이름 · 종류 · 크기 · 올린 날 · 더보기). */
export function MediaTable({
	inSubfolder,
	parentFolderId,
	folders,
	items,
	activeFileId,
	selectedIds,
	folderActions,
	onCreateFolder,
	onOpenFile,
	onToggleSelect,
	onToggleSelectAll,
	onMoveFile,
	onTrashFile,
}: MediaTableProps) {
	const m = useMessages();
	const selectedCount = items.filter((item) => selectedIds.has(item.id)).length;
	const allChecked = items.length > 0 && selectedCount === items.length;
	const someChecked = selectedCount > 0 && selectedCount < items.length;

	return (
		<ContextMenu
			trigger={
				<div data-slot="media-list-canvas" className="flex min-h-60 flex-1 flex-col gap-4 pt-1">
					<MediaFolderShelf
						inSubfolder={inSubfolder}
						parentFolderId={parentFolderId}
						folders={folders}
						actions={folderActions}
					/>

					<Table>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										checked={allChecked}
										indeterminate={someChecked}
										aria-label={m.media.selectAll}
										onCheckedChange={(checked) => onToggleSelectAll(Boolean(checked))}
									/>
								</TableHead>
								<TableHead grow>{m.media.name}</TableHead>
								<TableHead>{m.media.type}</TableHead>
								<TableHead align="end">{m.media.size}</TableHead>
								<TableHead align="end">{m.media.created}</TableHead>
								<TableHead compact />
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map((item) => {
								const selected = selectedIds.has(item.id);
								const active = activeFileId === item.id;
								const isImage = item.mime_type.startsWith("image/");
								const FallbackIcon = rowIconOf(item.mime_type);
								return (
									<TableRow key={item.id} selected={selected || active} interactive onClick={() => onOpenFile(item.id)}>
										<TableCell compact onClick={(event) => event.stopPropagation()}>
											<Checkbox
												checked={selected}
												aria-label={m.media.select(item.filename)}
												onCheckedChange={(checked) => onToggleSelect(item.id, Boolean(checked))}
											/>
										</TableCell>
										<TableCell grow>
											<span className="flex min-w-0 items-center gap-2.5">
												<span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-fill text-muted">
													{isImage ? (
														<img src={item.url} alt="" className="h-full w-full object-cover" />
													) : (
														<Icon icon={FallbackIcon} size="sm" />
													)}
												</span>
												<a
													href={`#/media?file=${encodeURIComponent(item.id)}`}
													onClick={(event) => {
														event.preventDefault();
														event.stopPropagation();
														onOpenFile(item.id);
													}}
													title={item.filename}
													className="inline-flex min-h-6 min-w-0 items-center truncate rounded-sm font-semibold text-ink no-underline outline-none hover:underline focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
												>
													{item.filename}
												</a>
											</span>
										</TableCell>
										<TableCell>
											<span className="text-label">{mediaKindLabel(item.mime_type)}</span>
										</TableCell>
										<TableCell align="end">
											<span className="text-muted tabular-nums">{formatBytes(item.size)}</span>
										</TableCell>
										<TableCell align="end">
											<span className="text-muted tabular-nums">{m.format.date(item.created_at)}</span>
										</TableCell>
										<TableCell compact onClick={(event) => event.stopPropagation()}>
											<Menu
												align="end"
												trigger={
													<Button variant="quiet" size="xs" iconOnly aria-label={`${item.filename} ${m.list.more}`}>
														<Icon icon={MoreHorizontal} size="sm" />
													</Button>
												}
											>
												<MenuItem onClick={() => onMoveFile(item)}>
													<Icon icon={FolderInput} size="sm" />
													<span>{m.list.bulk.move}</span>
												</MenuItem>
												<MenuSeparator />
												<MenuItem danger onClick={() => onTrashFile(item)}>
													<Icon icon={Trash2} size="sm" />
													<span>{m.media.remove}</span>
												</MenuItem>
											</Menu>
										</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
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
