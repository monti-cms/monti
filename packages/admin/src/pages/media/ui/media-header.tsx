import { Button, Icon, Menu, MenuItem, PageHeader, SegmentedControl } from "@monti-cms/ui";
import { Check, ChevronDown, LayoutGrid, List as ListIcon, Upload } from "lucide-react";
import { useRef } from "react";
import type { Folder } from "../../../data/types.ts";
import { FolderHeaderTitle } from "../../../entities/folder/ui/folder-header-title.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";
import type { MediaKind, MediaOrder, MediaSort, MediaViewMode } from "../model/media-model.ts";
import { MEDIA_KIND_OPTIONS, mediaKindOptionLabel } from "./media-menus.tsx";

export interface MediaHeaderProps {
	folders: readonly Folder[];
	currentFolderId: string | null;
	breadcrumbs: readonly Folder[];
	searchQuery: string;
	/** 지금 검색 · 종류 필터에 맞는 파일 수(폴더 제외). 읽는 중이면 없다. */
	count?: number;
	kind: MediaKind | "all";
	sort: MediaSort;
	order: MediaOrder;
	view: MediaViewMode;
	pending: boolean;
	onSelectFolder: (folderId: string | null) => void;
	onSearchSubmit: (value: string) => void;
	onSelectKind: (kind: MediaKind | "all") => void;
	onSelectSort: (sort: MediaSort, order: MediaOrder) => void;
	onSelectView: (view: MediaViewMode) => void;
	onUploadFiles: (files: readonly File[]) => void;
}

/** 미디어 상단 단일 헤더: `미디어 ▾` 제목 드롭다운과 파일 수(`62개`) + 검색 · (그리드: 종류/정렬) · 보기 전환 · `올리기`. */
export function MediaHeader({
	folders,
	currentFolderId,
	breadcrumbs,
	searchQuery,
	count,
	kind,
	sort,
	order,
	view,
	pending,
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
	const meta = [count === undefined ? null : m.media.count(count), isSearchingInFolder ? m.list.searchScopeAll : null]
		.filter((part) => part !== null)
		.join(" · ");
	const sortOptionLabel = (value: MediaSort, dir: MediaOrder) => {
		if (value === "filename") return dir === "desc" ? m.media.sortNameDescOption : m.media.sortNameOption;
		if (value === "size") return dir === "asc" ? m.media.sortSizeAscOption : m.media.sortSizeOption;
		return dir === "asc" ? m.media.sortOldestOption : m.media.sortNewestOption;
	};

	return (
		<PageHeader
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
			meta={meta === "" ? undefined : meta}
			actions={
				<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
					<HeaderSearchForm
						value={searchQuery}
						placeholder={m.list.searchPlaceholder}
						ariaLabel={m.media.search}
						onSubmit={onSearchSubmit}
					/>
					{view === "grid" ? (
						<>
							<Menu
								align="end"
								trigger={
									<Button variant="secondary" size="md" aria-label={m.media.kindFilter}>
										<span>{kind === "all" ? m.media.kindFilter : mediaKindOptionLabel(m, kind)}</span>
										<span className="text-ink-soft">
											<Icon icon={ChevronDown} size="sm" />
										</span>
									</Button>
								}
							>
								{MEDIA_KIND_OPTIONS.map((option) => (
									<MenuItem key={option} onClick={() => onSelectKind(option)}>
										<span className="flex-1">{mediaKindOptionLabel(m, option)}</span>
										<span className="inline-flex w-4 shrink-0 justify-end">
											{option === kind ? <Icon icon={Check} size="sm" /> : null}
										</span>
									</MenuItem>
								))}
							</Menu>
							<Menu
								align="end"
								trigger={
									<Button variant="secondary" size="md" aria-label={m.media.sortLabel}>
										<span>{sortOptionLabel(sort, order)}</span>
										<span className="text-ink-soft">
											<Icon icon={ChevronDown} size="sm" />
										</span>
									</Button>
								}
							>
								<MenuItem onClick={() => onSelectSort("created_at", "desc")}>
									<span className="flex-1">{m.media.sortNewestOption}</span>
									<span className="inline-flex w-4 shrink-0 justify-end">
										{sort === "created_at" && order === "desc" ? <Icon icon={Check} size="sm" /> : null}
									</span>
								</MenuItem>
								<MenuItem onClick={() => onSelectSort("filename", "asc")}>
									<span className="flex-1">{m.media.sortNameOption}</span>
									<span className="inline-flex w-4 shrink-0 justify-end">
										{sort === "filename" && order === "asc" ? <Icon icon={Check} size="sm" /> : null}
									</span>
								</MenuItem>
								<MenuItem onClick={() => onSelectSort("size", "desc")}>
									<span className="flex-1">{m.media.sortSizeOption}</span>
									<span className="inline-flex w-4 shrink-0 justify-end">
										{sort === "size" && order === "desc" ? <Icon icon={Check} size="sm" /> : null}
									</span>
								</MenuItem>
							</Menu>
						</>
					) : null}
					<SegmentedControl
						iconOnly
						aria-label={m.list.viewMode}
						value={view}
						onValueChange={(next) => onSelectView(next as MediaViewMode)}
						options={[
							{ value: "list", label: <Icon icon={ListIcon} size="sm" />, ariaLabel: m.media.viewList },
							{ value: "grid", label: <Icon icon={LayoutGrid} size="sm" />, ariaLabel: m.media.viewGrid },
						]}
					/>
					<input
						ref={fileInputRef}
						type="file"
						multiple
						tabIndex={-1}
						aria-hidden="true"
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
	);
}
