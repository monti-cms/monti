import { Button, Icon, Menu, MenuItem, PageHeader, SegmentedControl } from "@monti-cms/ui";
import { Check, ChevronDown, LayoutGrid, List as ListIcon, Upload } from "lucide-react";
import { type ReactNode, useRef } from "react";
import type { Folder } from "../../../data/types.ts";
import { FolderHeaderTitle } from "../../../entities/folder/ui/folder-header-title.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";
import type { MediaKind, MediaOrder, MediaSort, MediaViewMode } from "../model/media-model.ts";

export interface MediaHeaderProps {
	folders: readonly Folder[];
	currentFolderId: string | null;
	breadcrumbs: readonly Folder[];
	searchQuery: string;
	kind: MediaKind | "all";
	sort: MediaSort;
	order: MediaOrder;
	view: MediaViewMode;
	pending: boolean;
	sidebarToggle?: ReactNode;
	onSelectFolder: (folderId: string | null) => void;
	onSearchSubmit: (value: string) => void;
	onSelectKind: (kind: MediaKind | "all") => void;
	onSelectSort: (sort: MediaSort, order: MediaOrder) => void;
	onSelectView: (view: MediaViewMode) => void;
	onUploadFiles: (files: readonly File[]) => void;
}

const KIND_OPTIONS: readonly (MediaKind | "all")[] = ["all", "image", "video", "audio", "file"];

/** 미디어 상단 헤더(`미디어 ▾` 제목 드롭다운 · 검색 · `올리기`)와 아래 필터·정렬·보기 줄. */
export function MediaHeader({
	folders,
	currentFolderId,
	breadcrumbs,
	searchQuery,
	kind,
	sort,
	view,
	pending,
	sidebarToggle,
	onSelectFolder,
	onSearchSubmit,
	onSelectKind,
	onSelectSort,
	onSelectView,
	onUploadFiles,
}: MediaHeaderProps) {
	const m = useMessages();
	const fileInputRef = useRef<HTMLInputElement>(null);

	const isSearchingInFolder = searchQuery.trim().length > 0 && currentFolderId !== null;
	const kindLabel = (value: MediaKind | "all") => {
		if (value === "image") return m.media.kindImage;
		if (value === "video") return m.media.kindVideo;
		if (value === "audio") return m.media.kindAudio;
		if (value === "file") return m.media.kindFile;
		return m.media.kindAll;
	};
	const sortOptionLabel = (value: MediaSort) => {
		if (value === "filename") return m.media.sortNameOption;
		if (value === "size") return m.media.sortSizeOption;
		return m.media.sortNewestOption;
	};

	return (
		<div className="flex flex-col gap-3">
			<PageHeader
				beforeTitle={sidebarToggle}
				title={
					<FolderHeaderTitle
						rootLabel={m.pages.media}
						folders={folders}
						currentFolderId={currentFolderId}
						breadcrumbs={breadcrumbs}
						isSearchingInFolder={isSearchingInFolder}
						onSelectFolder={onSelectFolder}
					/>
				}
				meta={isSearchingInFolder ? m.list.searchScopeAll : undefined}
				actions={
					<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
						<HeaderSearchForm
							value={searchQuery}
							placeholder={m.list.searchPlaceholder}
							ariaLabel={m.media.search}
							onSubmit={onSearchSubmit}
						/>
						<input
							ref={fileInputRef}
							type="file"
							multiple
							aria-label={m.media.upload}
							className="sr-only"
							onChange={(event) => {
								const list = event.target.files;
								if (list && list.length > 0) onUploadFiles(Array.from(list));
								event.target.value = "";
							}}
						/>
						<Button variant="primary" size="md" disabled={pending} onClick={() => fileInputRef.current?.click()}>
							<Icon icon={Upload} size="sm" />
							{m.media.upload}
						</Button>
					</div>
				}
			/>

			<div data-slot="media-filter-bar" className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<Menu
						align="start"
						trigger={
							<Button variant="secondary" size="md" aria-label={m.media.kindFilter}>
								<span>
									{m.media.kindFilter}: {kindLabel(kind)}
								</span>
								<span className="text-muted">
									<Icon icon={ChevronDown} size="sm" />
								</span>
							</Button>
						}
					>
						{KIND_OPTIONS.map((option) => (
							<MenuItem key={option} onClick={() => onSelectKind(option)}>
								<span className="flex-1">{kindLabel(option)}</span>
								<span className="inline-flex w-4 shrink-0 justify-end">
									{option === kind ? <Icon icon={Check} size="sm" /> : null}
								</span>
							</MenuItem>
						))}
					</Menu>
				</div>

				<div className="flex items-center gap-2">
					<Menu
						align="end"
						trigger={
							<Button variant="quiet" size="md" aria-label={m.media.sortLabel}>
								<span>{sortOptionLabel(sort)}</span>
								<span className="text-muted">
									<Icon icon={ChevronDown} size="sm" />
								</span>
							</Button>
						}
					>
						<MenuItem onClick={() => onSelectSort("created_at", "desc")}>
							<span className="flex-1">{m.media.sortNewestOption}</span>
							<span className="inline-flex w-4 shrink-0 justify-end">
								{sort === "created_at" ? <Icon icon={Check} size="sm" /> : null}
							</span>
						</MenuItem>
						<MenuItem onClick={() => onSelectSort("filename", "asc")}>
							<span className="flex-1">{m.media.sortNameOption}</span>
							<span className="inline-flex w-4 shrink-0 justify-end">
								{sort === "filename" ? <Icon icon={Check} size="sm" /> : null}
							</span>
						</MenuItem>
						<MenuItem onClick={() => onSelectSort("size", "desc")}>
							<span className="flex-1">{m.media.sortSizeOption}</span>
							<span className="inline-flex w-4 shrink-0 justify-end">
								{sort === "size" ? <Icon icon={Check} size="sm" /> : null}
							</span>
						</MenuItem>
					</Menu>

					<SegmentedControl
						size="sm"
						iconOnly
						aria-label={m.list.viewMode}
						value={view}
						onValueChange={(next) => onSelectView(next as MediaViewMode)}
						options={[
							{ value: "grid", label: <Icon icon={LayoutGrid} size="sm" />, ariaLabel: m.media.viewGrid },
							{ value: "list", label: <Icon icon={ListIcon} size="sm" />, ariaLabel: m.media.viewList },
						]}
					/>
				</div>
			</div>
		</div>
	);
}
