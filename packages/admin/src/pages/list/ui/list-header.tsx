import { Button, Icon, Menu, MenuItem, PageHeader, SegmentedControl } from "@monti-cms/ui";
import { Check, ChevronDown, LayoutGrid, List as ListIcon, Plus } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { FolderHeaderTitle } from "../../../entities/folder/ui/folder-header-title.tsx";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";

export interface ListHeaderProps {
	collectionLabel: string;
	schemaReady?: boolean;
	folders: readonly Folder[];
	currentFolderId: string | null;
	breadcrumbs: readonly Folder[];
	locales: readonly string[];
	selectedLocale: string;
	view: "list" | "sheet";
	searchQuery: string;
	/** 지금 검색 · 필터에 맞는 글 수(폴더 행 제외). 읽는 중이면 없다. */
	count?: number;
	onSelectFolder: (folderId: string | null) => void;
	onSelectLocale: (locale: string) => void;
	onSelectView: (view: "list" | "sheet") => void;
	onCreateEntry: () => void;
	onSearchSubmit: (value: string) => void;
}

/** 컬렉션 목록 상단 헤더: 좌측 제목·폴더 인라인 드롭다운(`글 ▾` / `글 › 안내 ▾`)과 글 수(`16편`), 우측 40px 툴바(상시 검색 · 언어 · 보기 · `+ 새 글`). */
export function ListHeader({
	collectionLabel,
	schemaReady = true,
	folders,
	currentFolderId,
	breadcrumbs,
	locales,
	selectedLocale,
	view,
	searchQuery,
	count,
	onSelectFolder,
	onSelectLocale,
	onSelectView,
	onCreateEntry,
	onSearchSubmit,
}: ListHeaderProps) {
	const m = useMessages();
	const isSearchingInFolder = searchQuery.trim().length > 0 && currentFolderId !== null;
	const titleNode = !schemaReady ? (
		<span aria-hidden="true" className="inline-block h-7 w-20" />
	) : (
		<FolderHeaderTitle
			rootLabel={collectionLabel}
			folders={folders}
			currentFolderId={currentFolderId}
			breadcrumbs={breadcrumbs}
			isSearchingInFolder={isSearchingInFolder}
			onSelectFolder={onSelectFolder}
		/>
	);

	const metaParts = [
		count === undefined ? null : m.list.count(count),
		isSearchingInFolder ? m.list.searchScopeAll : null,
	];
	const meta = metaParts.filter((part) => part !== null).join(" · ");
	const metaNode = schemaReady && meta !== "" ? meta : undefined;

	return (
		<PageHeader
			title={titleNode}
			meta={metaNode}
			actions={
				schemaReady ? (
					<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
						<HeaderSearchForm
							value={searchQuery}
							placeholder={m.list.searchPlaceholder}
							ariaLabel={m.list.search}
							clearLabel={m.list.searchClose}
							onSubmit={onSearchSubmit}
						/>
						{locales.length > 1 ? (
							<Menu
								align="end"
								trigger={
									<Button variant="secondary" size="md" aria-label={m.list.localeLabel}>
										<span>{localeName(selectedLocale, selectedLocale)}</span>
										<span className="text-ink-soft">
											<Icon icon={ChevronDown} size="sm" />
										</span>
									</Button>
								}
							>
								{locales.map((code) => (
									<MenuItem key={code} onClick={() => onSelectLocale(code)}>
										<span className="flex flex-1 items-baseline gap-1.5 pe-4">
											<span>{localeName(code, code)}</span>
											<span className="font-mono text-ink-soft text-type-caption">{code.toUpperCase()}</span>
										</span>
										<span className="inline-flex w-4 shrink-0 justify-end">
											{code === selectedLocale ? <Icon icon={Check} size="sm" /> : null}
										</span>
									</MenuItem>
								))}
							</Menu>
						) : null}
						<SegmentedControl
							iconOnly
							aria-label={m.list.viewMode}
							value={view}
							onValueChange={(next) => onSelectView(next as "list" | "sheet")}
							options={[
								{ value: "list", label: <Icon icon={ListIcon} size="sm" />, ariaLabel: m.list.viewList },
								{ value: "sheet", label: <Icon icon={LayoutGrid} size="sm" />, ariaLabel: m.list.viewSheet },
							]}
						/>
						<Button variant="brand" size="md" onClick={onCreateEntry}>
							<Icon icon={Plus} size="sm" />
							{m.list.createItem(collectionLabel)}
						</Button>
					</div>
				) : (
					<div aria-hidden="true" className="h-8" />
				)
			}
		/>
	);
}
