import {
	Button,
	Divider,
	Field,
	FieldAffix,
	FloatingPanel,
	Icon,
	Input,
	LoadErrorBanner,
	Menu,
	MenuItem,
	MenuSeparator,
	ReadFailure,
	Skeleton,
	Thumbnail,
} from "@monti-cms/ui";
import { File as FileIcon, Film, MoreHorizontal, Music, RefreshCw, Trash2 } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import type { MediaDetail } from "../../../data/types.ts";
import { formatBytes, mediaKindLabel } from "../../../entities/media/model/media-file.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { joinFilename, splitFilename } from "../model/media-model.ts";
import { MediaDetailUsesSection, type OpenEntryTarget } from "./media-detail-uses.tsx";

export type { OpenEntryTarget };

export interface MediaDetailPanelProps {
	detail?: MediaDetail;
	usesLoading?: boolean;
	detailError?: boolean;
	detailStale?: boolean;
	onRetryDetail?: () => void;
	pending: boolean;
	onClose: () => void;
	onRename: (id: string, filename: string) => Promise<boolean>;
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
		if (pending) return;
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
		if (isComposingKey(event) || event.defaultPrevented) return;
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
				{ext ? <FieldAffix slot="media-filename-ext">{ext}</FieldAffix> : null}
			</div>
		</Field>
	);
}

/** 오른쪽 340px 미디어 상세 패널: 미리보기 · 확장자 분리 이름 인라인 수정 · 폴더 이동 · 정보 · 쓰는 곳. */
export function MediaDetailPanel({
	detail,
	usesLoading = false,
	detailError = false,
	detailStale = false,
	onRetryDetail,
	pending,
	onClose,
	onRename,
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
				<ReadFailure
					presentation="panel"
					primary={false}
					title={m.media.loadErrorTitle}
					retryLabel={m.list.retry}
					onRetry={onRetryDetail}
				/>
			</FloatingPanel>
		);
	}

	if (!detail) {
		return (
			<FloatingPanel width="md" title={m.list.loading} closeLabel={m.media.closeDetail} onClose={onClose}>
				<div className="flex flex-col gap-4">
					<div className="h-44">
						<Skeleton corner="control" motion="pulse" />
					</div>
					<Skeleton corner="control" height="control" motion="pulse" />
					<div className="w-2/3">
						<Skeleton corner="control" height="control" motion="pulse" />
					</div>
				</div>
			</FloatingPanel>
		);
	}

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
				detailStale ? undefined : (
					<>
						<input
							ref={replaceInputRef}
							type="file"
							name="file"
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
				)
			}
		>
			<div className="flex flex-col gap-5">
				{detailStale && onRetryDetail ? (
					<LoadErrorBanner title={m.media.detailRefreshError} retryLabel={m.list.retry} onRetry={onRetryDetail} />
				) : null}
				<div className="h-44 w-full">
					<Thumbnail size="preview">
						{isImage ? (
							<img src={detail.url} alt={detail.filename} className="h-full w-full object-cover" />
						) : (
							<span className="flex flex-col items-center gap-2">
								<Icon icon={NonImageIcon} size="lg" />
								<span className="font-mono text-type-caption">{mediaKindLabel(detail.mime_type)}</span>
							</span>
						)}
					</Thumbnail>
				</div>

				<section className="flex flex-col gap-3">
					<MediaNameField key={detail.id} detail={detail} pending={pending || detailStale} onRename={onRename} />
				</section>
				<Divider />

				<section className="flex flex-col gap-2">
					<h3 className="m-0 font-bold text-ink text-type-label">{m.media.infoSection}</h3>
					<dl className="m-0 flex flex-col gap-2 text-type-menu">
						<div className="flex items-center gap-3">
							<dt className="w-16 shrink-0 text-ink-soft text-type-label">{m.media.type}</dt>
							<dd className="m-0 min-w-0 flex-1 truncate text-ink">{mediaKindLabel(detail.mime_type)}</dd>
						</div>
						<div className="flex items-center gap-3">
							<dt className="w-16 shrink-0 text-ink-soft text-type-label">{m.media.size}</dt>
							<dd className="m-0 min-w-0 flex-1 truncate text-ink tabular-nums">{sizeDisplay}</dd>
						</div>
						<div className="flex items-center gap-3">
							<dt className="w-16 shrink-0 text-ink-soft text-type-label">{m.media.created}</dt>
							<dd className="m-0 min-w-0 flex-1 truncate text-ink tabular-nums">{m.format.date(detail.created_at)}</dd>
						</div>
					</dl>
				</section>
				<Divider />

				<MediaDetailUsesSection uses={detail.uses} loading={usesLoading} onOpenEntry={onOpenEntry} />
			</div>
		</FloatingPanel>
	);
}
