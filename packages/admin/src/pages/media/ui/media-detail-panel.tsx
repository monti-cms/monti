import { Button, Field, FloatingPanel, Icon, Input, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import {
	ChevronDown,
	File as FileIcon,
	Film,
	Folder as FolderIcon,
	MoreHorizontal,
	Music,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Folder, MediaDetail } from "../../../data/types.ts";
import { FolderTreeMenuItems } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { formatBytes, joinFilename, mediaKindLabel, splitFilename } from "../model/media-model.ts";
import { MediaDetailUsesSection, type OpenEntryTarget } from "./media-detail-uses.tsx";

export type { OpenEntryTarget };

export interface MediaDetailPanelProps {
	detail?: MediaDetail;
	usesLoading?: boolean;
	detailError?: boolean;
	onRetryDetail?: () => void;
	folders: readonly Folder[];
	pending: boolean;
	onClose: () => void;
	onRename: (id: string, filename: string) => Promise<boolean>;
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

function MediaNameField({
	detail,
	pending,
	onRename,
}: {
	detail: MediaDetail;
	pending: boolean;
	onRename: (id: string, filename: string) => Promise<boolean>;
}) {
	const m = useMessages();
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
			void onRename(detail.id, joined).then((ok) => {
				if (!ok) setDraftStem(initialStem);
			});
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

	return (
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
	);
}

/** 오른쪽 340px 미디어 상세 패널: 미리보기 · 확장자 분리 이름 인라인 수정 · 폴더 이동 · 정보 · 쓰는 곳. */
export function MediaDetailPanel({
	detail,
	usesLoading = false,
	detailError = false,
	onRetryDetail,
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
	const replaceInputRef = useRef<HTMLInputElement>(null);

	if (detailError) {
		return (
			<FloatingPanel
				width="md"
				title={detail?.filename ?? m.pages.media}
				closeLabel={m.media.closeDetail}
				onClose={onClose}
			>
				<div className="flex flex-col gap-3">
					<p className="m-0 text-label text-type-menu">{m.media.loadErrorTitle}</p>
					{onRetryDetail ? (
						<div>
							<Button variant="secondary" size="sm" onClick={onRetryDetail}>
								{m.list.retry}
							</Button>
						</div>
					) : null}
				</div>
			</FloatingPanel>
		);
	}

	if (!detail) {
		return (
			<FloatingPanel width="md" title={m.list.loading} closeLabel={m.media.closeDetail} onClose={onClose}>
				<div className="flex flex-col gap-4">
					<div className="h-44 w-full animate-pulse rounded-xl bg-fill" />
					<div className="h-8 w-full animate-pulse rounded-lg bg-fill" />
					<div className="h-8 w-2/3 animate-pulse rounded-lg bg-fill" />
				</div>
			</FloatingPanel>
		);
	}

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
						tabIndex={-1}
						aria-hidden="true"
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
					<MediaNameField key={detail.id} detail={detail} pending={pending} onRename={onRename} />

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

				<MediaDetailUsesSection uses={detail.uses} loading={usesLoading} onOpenEntry={onOpenEntry} />
			</div>
		</FloatingPanel>
	);
}
