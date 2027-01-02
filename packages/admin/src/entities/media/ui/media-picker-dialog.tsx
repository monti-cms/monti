import {
	Banner,
	Button,
	Dialog,
	EmptyState,
	HeaderCrumbButton,
	Icon,
	PickTile,
	RadioGroup,
	ReadLoading,
	TileGrid,
} from "@monti-cms/ui";
import { ChevronRight, Upload } from "lucide-react";
import { Fragment, useCallback, useLayoutEffect, useRef, useState } from "react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";
import { ReadRefreshNotice } from "../../../shared/ui/read-refresh-notice.tsx";
import { VirtualTiles } from "../../../shared/ui/virtual-list.tsx";
import { FolderShelf } from "../../folder/ui/folder-shelf.tsx";
import { LoadMoreItems } from "../../folder/ui/load-more-items.tsx";
import { mediaFolderPath, mediaMetaText } from "../model/media-file.ts";
import { MediaKindMenu } from "./media-kind-menu.tsx";
import { MediaLoadError } from "./media-load-error.tsx";
import { MediaThumb } from "./media-thumb.tsx";
import { UploadFailureNotice } from "./upload-failure-notice.tsx";
import { type MediaPickerMode, useMediaPicker } from "./use-media-picker.ts";

type Picker = ReturnType<typeof useMediaPicker>;

interface MediaPickerDialogProps extends MediaPickerMode {
	onClose: () => void;
	/** `선택`을 눌렀을 때. 하나만 고르는 자리면 배열에 하나가 담긴다. */
	onPick: (items: readonly MediaItem[]) => void;
}

/** 제목 자리의 폴더 경로. 맨 위에서는 창 제목만 있다. */
function PickerTitle({
	title,
	breadcrumbs,
	onOpenFolder,
}: {
	title: string;
	breadcrumbs: readonly Folder[];
	onOpenFolder: (folderId: string | null) => void;
}) {
	const current = breadcrumbs.at(-1);
	if (!current) return title;
	const above = [{ id: null, name: title }, ...breadcrumbs.slice(0, -1)];
	return (
		<span className="flex min-w-0 max-w-full items-center gap-0.5">
			{above.map((crumb, index) => (
				<Fragment key={crumb.id ?? "root"}>
					<HeaderCrumbButton flushStart={index === 0} onClick={() => onOpenFolder(crumb.id)}>
						<span className="truncate">{crumb.name}</span>
					</HeaderCrumbButton>
					<span aria-hidden="true" className="flex shrink-0 text-ink-soft">
						<Icon icon={ChevronRight} size="sm" />
					</span>
				</Fragment>
			))}
			<span className="min-w-0 truncate ps-1">{current.name}</span>
		</span>
	);
}

function PickerUpload({ picker, imageOnly, many }: { picker: Picker } & MediaPickerMode) {
	const m = useMessages();
	const input = useRef<HTMLInputElement>(null);
	return (
		<>
			<input
				ref={input}
				type="file"
				name="files"
				multiple={many}
				accept={imageOnly ? "image/*" : undefined}
				tabIndex={-1}
				aria-hidden="true"
				aria-label={m.media.upload}
				className="sr-only"
				onChange={(event) => {
					void picker.upload([...(event.target.files ?? [])]);
					event.target.value = "";
				}}
			/>
			<Button variant="secondary" size="md" disabled={picker.uploading} onClick={() => input.current?.click()}>
				<Icon icon={Upload} size="sm" />
				{m.media.upload}
			</Button>
		</>
	);
}

function PickerTiles({
	picker,
	many = false,
	viewport,
}: {
	picker: Picker;
	many?: boolean;
	viewport: HTMLElement | null;
}) {
	const pickedIds = new Set(picker.picked.map((item) => item.id));
	const tiles = (
		<VirtualTiles items={picker.items} grid={TileGrid} rowPx={210} overscan={3} viewport={viewport}>
			{(item) => (
				<PickTile
					key={item.id}
					slot="media-pick-tile"
					preview={<MediaThumb item={item} preview={picker.previews.get(item.id)} />}
					title={item.filename}
					meta={<span className="truncate text-ink-soft text-type-caption tabular-nums">{mediaMetaText(item)}</span>}
					checked={pickedIds.has(item.id)}
					pick={many ? { many, onChange: (checked) => picker.pick(item, checked) } : { many, value: item.id }}
				/>
			)}
		</VirtualTiles>
	);
	if (many) return tiles;
	return (
		<RadioGroup
			value={picker.picked[0]?.id ?? null}
			onValueChange={(id) => {
				const item = picker.items.find((each) => each.id === id);
				if (item) picker.pick(item);
			}}
		>
			{tiles}
		</RadioGroup>
	);
}

function PickerBody({ picker, many }: { picker: Picker; many?: boolean }) {
	const m = useMessages();
	const hrefOf = useHrefOf();
	const { folderId, search, kind } = picker;
	const top = useRef<HTMLDivElement>(null);
	const uploadNotice = useRef<HTMLDivElement>(null);
	// 창 안에서는 `ScrollArea`가 아니라 창의 몸이 스크롤한다.
	const [viewport, setViewport] = useState<HTMLElement | null>(null);
	const attach = useCallback((node: HTMLDivElement | null) => {
		top.current = node;
		setViewport(node?.closest<HTMLElement>('[data-slot="dialog-body"]') ?? null);
	}, []);
	// 보는 자리가 바뀌면 맨 위부터 보인다. 내려간 채로 두면 짧아진 목록의 끝이 보여 다음 묶음을 저절로 부른다.
	const resetKey = `${folderId ?? ""}\0${search}\0${kind}`;
	const prevResetKey = useRef(resetKey);
	useLayoutEffect(() => {
		if (prevResetKey.current === resetKey) return;
		prevResetKey.current = resetKey;
		top.current?.scrollIntoView({ block: "start" });
	}, [resetKey]);
	// 업로드가 끝난 뒤 새 오류가 화면 밖에 있을 때에만 안내가 보이는 곳으로 옮긴다.
	useLayoutEffect(() => {
		const notice = uploadNotice.current;
		if (picker.isError || picker.isLoading || !picker.uploadFailure || !notice || !viewport) return;
		const rect = notice.getBoundingClientRect();
		const view = viewport.getBoundingClientRect();
		if (rect.top < view.top || rect.bottom > view.bottom) notice.scrollIntoView({ block: "nearest" });
	}, [picker.uploadFailure, viewport, picker.isError, picker.isLoading]);
	if (picker.isError) return <MediaLoadError onRetry={picker.retry} />;
	if (picker.isLoading) return <ReadLoading label={m.list.loading} layout="inline" delayed={false} />;
	const filtered = search !== "" || kind !== "all";
	return (
		<div ref={attach} className="flex min-h-full flex-col gap-4">
			{picker.uploadError ? <Banner tone="error">{picker.uploadError}</Banner> : null}
			{picker.uploadFailure ? (
				<div ref={uploadNotice}>
					<UploadFailureNotice report={picker.uploadFailure} onDismiss={picker.dismissUploadFailure} />
				</div>
			) : null}
			<ReadRefreshNotice state={picker.readState} />
			<FolderShelf
				listing={picker.folderListing}
				folderHref={(folderId) => hrefOf(mediaFolderPath(folderId))}
				actions={{ onOpenFolder: picker.openFolder, onOpenParent: picker.openFolder }}
				viewport={viewport}
			/>
			{picker.items.length > 0 ? (
				<PickerTiles picker={picker} many={many} viewport={viewport} />
			) : (
				<div className="flex flex-1 items-center justify-center py-8">
					<EmptyState title={filtered ? m.media.noMatch.title : m.media.empty.title} />
				</div>
			)}
			<LoadMoreItems more={picker.more} />
		</div>
	);
}

/** 미디어를 골라 넣는 창. 열 때마다 맨 위 폴더 · 빈 선택에서 시작하고, 닫으면 아무것도 바꾸지 않는다. */
export function MediaPickerDialog({ imageOnly = false, many = false, onClose, onPick }: MediaPickerDialogProps) {
	const m = useMessages();
	const picker = useMediaPicker({ imageOnly, many });
	return (
		<Dialog
			open
			size="lg"
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={
				<PickerTitle
					title={imageOnly ? m.media.picker.imageTitle : m.media.picker.title}
					breadcrumbs={picker.breadcrumbs}
					onOpenFolder={picker.openFolder}
				/>
			}
			closeLabel={m.media.picker.close}
			headerActions={
				<>
					<HeaderSearchForm
						value={picker.search}
						placeholder={m.list.searchPlaceholder}
						ariaLabel={m.media.search}
						onSubmit={(value) => picker.submitSearch(value.trim())}
					/>
					{imageOnly ? null : <MediaKindMenu kind={picker.kind} onSelectKind={picker.selectKind} />}
					<PickerUpload picker={picker} imageOnly={imageOnly} many={many} />
				</>
			}
			actions={
				<>
					<Button variant="quiet" size="sm" onClick={onClose}>
						{m.cancel}
					</Button>
					<Button
						variant="primary"
						size="sm"
						disabled={picker.uploading || picker.picked.length === 0}
						onClick={() => {
							picker.remember(picker.picked);
							onPick(picker.picked);
							onClose();
						}}
					>
						{m.media.picker.choose}
					</Button>
				</>
			}
		>
			<PickerBody picker={picker} many={many} />
		</Dialog>
	);
}
