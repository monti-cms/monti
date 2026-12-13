import { Button, Field, FloatingPanel, Icon, Input, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { useQueries } from "@tanstack/react-query";
import {
	ChevronDown,
	File as FileIcon,
	FileText,
	Film,
	Folder as FolderIcon,
	MoreHorizontal,
	Music,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Folder, MediaDetail } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { FolderTreeMenuItems } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { dedupeMediaUses, formatBytes, joinFilename, mediaKindLabel, splitFilename } from "../model/media-model.ts";

export interface OpenEntryTarget {
	collection: string;
	id: string;
	locale: string;
}

export interface MediaDetailPanelProps {
	detail: MediaDetail;
	folders: readonly Folder[];
	pending: boolean;
	onClose: () => void;
	onRename: (id: string, filename: string) => void;
	onMoveFolder: (id: string, folderId: string | null) => void;
	onReplaceFile: (id: string, file: File) => void;
	onTrash: (detail: MediaDetail) => void;
	onOpenEntry?: (target: OpenEntryTarget) => void;
}

function previewIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

/** 오른쪽 340px 미디어 상세 패널: 미리보기 · 확장자 분리 이름 인라인 수정 · 폴더 이동 · 정보 · 쓰는 곳. */
export function MediaDetailPanel({
	detail,
	folders,
	pending,
	onClose,
	onRename,
	onMoveFolder,
	onReplaceFile,
	onTrash,
	onOpenEntry,
}: MediaDetailPanelProps) {
	const m = useMessages();
	const client = useAdminClient();
	const replaceInputRef = useRef<HTMLInputElement>(null);

	const { stem: initialStem, ext } = useMemo(() => splitFilename(detail.filename), [detail.filename]);
	const [draftStem, setDraftStem] = useState(initialStem);
	const skipBlurRef = useRef(false);

	useEffect(() => {
		setDraftStem(initialStem);
	}, [initialStem]);

	const commitRename = () => {
		const joined = joinFilename(draftStem, ext);
		if (joined === null) {
			setDraftStem(initialStem);
			return;
		}
		if (joined !== detail.filename) {
			onRename(detail.id, joined);
		}
	};

	const handleNameBlur = () => {
		if (skipBlurRef.current) {
			skipBlurRef.current = false;
			return;
		}
		commitRename();
	};

	const handleNameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.nativeEvent.isComposing || event.keyCode === 229) return;
		if (event.key === "Enter") {
			event.preventDefault();
			skipBlurRef.current = true;
			commitRename();
			event.currentTarget.blur();
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			skipBlurRef.current = true;
			setDraftStem(initialStem);
			event.currentTarget.blur();
		}
	};

	const uniqueUses = useMemo(() => dedupeMediaUses(detail.uses), [detail.uses]);
	const entryUses = useMemo(() => uniqueUses.filter((use) => use.source_kind === "entry"), [uniqueUses]);
	const templateUses = useMemo(() => uniqueUses.filter((use) => use.source_kind === "template"), [uniqueUses]);

	const entryQueriesResult = useQueries({
		queries: entryUses.map((use) => ({
			...entryQueries.detail(client, use.source_id),
			retry: false,
		})),
	});

	const currentFolder = folders.find((folder) => folder.id === detail.folder_id);
	const isImage = detail.mime_type.startsWith("image/");
	const NonImageIcon = previewIconOf(detail.mime_type);
	const sizeDisplay =
		isImage && detail.width && detail.height
			? `${detail.width}×${detail.height} · ${formatBytes(detail.size)}`
			: formatBytes(detail.size);

	return (
		<FloatingPanel
			width="md"
			title={detail.filename}
			closeLabel={m.media.closeDetail}
			onClose={onClose}
			headerActions={
				<>
					<input
						ref={replaceInputRef}
						type="file"
						aria-label={m.media.replace}
						className="sr-only"
						onChange={(event) => {
							const nextFile = event.target.files?.[0];
							if (nextFile) onReplaceFile(detail.id, nextFile);
							event.target.value = "";
						}}
					/>
					<Menu
						align="end"
						trigger={
							<Button variant="quiet" size="sm" iconOnly disabled={pending} aria-label={m.list.more}>
								<Icon icon={MoreHorizontal} size="sm" />
							</Button>
						}
					>
						<MenuItem disabled={pending} onClick={() => replaceInputRef.current?.click()}>
							<Icon icon={RefreshCw} size="sm" />
							<span>{m.media.replace}</span>
						</MenuItem>
						<MenuSeparator />
						<MenuItem danger disabled={pending} onClick={() => onTrash(detail)}>
							<Icon icon={Trash2} size="sm" />
							<span>{m.media.remove}</span>
						</MenuItem>
					</Menu>
				</>
			}
		>
			<div className="flex flex-col gap-5">
				<div className="flex h-44 w-full items-center justify-center overflow-hidden rounded-xl bg-fill">
					{isImage ? (
						<img src={detail.url} alt={detail.filename} className="h-full w-full object-cover" />
					) : (
						<div className="flex flex-col items-center gap-2 text-muted">
							<Icon icon={NonImageIcon} size="lg" />
							<span className="font-mono text-type-caption">{mediaKindLabel(detail.mime_type)}</span>
						</div>
					)}
				</div>

				<section className="flex flex-col gap-3 border-divider border-b pb-5">
					<h3 className="m-0 font-bold text-ink text-type-label">{m.media.fileSection}</h3>
					<Field label={m.media.name}>
						<div className="flex items-center gap-1.5">
							<Input
								size="md"
								aria-label={m.media.name}
								value={draftStem}
								disabled={pending}
								onChange={(event) => setDraftStem(event.target.value)}
								onBlur={handleNameBlur}
								onKeyDown={handleNameKeyDown}
							/>
							{ext ? (
								<span
									data-slot="media-filename-ext"
									className="inline-flex h-8 shrink-0 items-center rounded-lg bg-fill px-2.5 font-mono text-muted text-type-caption"
								>
									{ext}
								</span>
							) : null}
						</div>
					</Field>

					<Field label={m.media.folder}>
						<Menu
							align="start"
							trigger={
								<Button variant="secondary" size="md" disabled={pending} aria-label={m.media.folder}>
									<span className="shrink-0 text-muted">
										<Icon icon={FolderIcon} size="sm" />
									</span>
									<span className="min-w-0 flex-1 truncate text-start">
										{currentFolder ? currentFolder.name : m.list.folderRoot}
									</span>
									<span className="shrink-0 text-muted">
										<Icon icon={ChevronDown} size="sm" />
									</span>
								</Button>
							}
						>
							<FolderTreeMenuItems
								folders={folders}
								selectedFolderId={detail.folder_id}
								onSelect={(nextFolderId) => {
									if (nextFolderId !== detail.folder_id) onMoveFolder(detail.id, nextFolderId);
								}}
							/>
						</Menu>
					</Field>
				</section>

				<section className="flex flex-col gap-2 border-divider border-b pb-5">
					<h3 className="m-0 font-bold text-ink text-type-label">{m.media.infoSection}</h3>
					<dl className="m-0 flex flex-col gap-2 text-type-menu">
						<div className="flex items-center gap-3">
							<dt className="w-16 shrink-0 text-label text-type-label">{m.media.type}</dt>
							<dd className="m-0 min-w-0 flex-1 truncate text-ink">{mediaKindLabel(detail.mime_type)}</dd>
						</div>
						<div className="flex items-center gap-3">
							<dt className="w-16 shrink-0 text-label text-type-label">{m.media.size}</dt>
							<dd className="m-0 min-w-0 flex-1 truncate text-ink tabular-nums">{sizeDisplay}</dd>
						</div>
						<div className="flex items-center gap-3">
							<dt className="w-16 shrink-0 text-label text-type-label">{m.media.created}</dt>
							<dd className="m-0 min-w-0 flex-1 truncate text-ink tabular-nums">{m.format.date(detail.created_at)}</dd>
						</div>
					</dl>
				</section>

				<section className="flex flex-col gap-2.5">
					<div className="flex items-center gap-1.5">
						<h3 className="m-0 font-bold text-ink text-type-label">{m.media.uses}</h3>
						<span className="text-muted text-type-label tabular-nums">{uniqueUses.length}</span>
					</div>
					{uniqueUses.length === 0 ? (
						<p className="m-0 text-muted text-type-menu">{m.media.noUses}</p>
					) : (
						<ul className="m-0 flex list-none flex-col gap-1 p-0">
							{entryUses.map((use, index) => {
								const entry = entryQueriesResult[index]?.data;
								const title =
									(typeof entry?.fields.title === "string" && entry.fields.title.trim()) ||
									(typeof entry?.fields.name === "string" && entry.fields.name.trim()) ||
									entry?.slug ||
									use.source_id;
								return (
									<li key={`entry:${use.source_id}`}>
										<Button
											variant="quiet"
											size="sm"
											disabled={!entry || !onOpenEntry}
											onClick={() => {
												if (entry && onOpenEntry) {
													onOpenEntry({
														collection: entry.collection,
														id: entry.id,
														locale: entry.source_locale,
													});
												}
											}}
										>
											<Icon icon={FileText} size="sm" />
											<span className="truncate">{title}</span>
										</Button>
									</li>
								);
							})}
							{templateUses.map((use) => (
								<li
									key={`template:${use.source_id}`}
									className="flex h-7 items-center gap-2 px-2 text-label text-type-label"
								>
									<Icon icon={FileText} size="sm" />
									<span className="truncate">{m.media.templateLabel}</span>
								</li>
							))}
						</ul>
					)}
				</section>
			</div>
		</FloatingPanel>
	);
}
