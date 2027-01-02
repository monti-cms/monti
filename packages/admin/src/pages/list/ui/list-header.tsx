import { Icon, PageHeader, SegmentedControl, SplitButton } from "@monti-cms/ui";
import { LayoutGrid, List as ListIcon, Plus } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { FolderHeaderTitle } from "../../../entities/folder/ui/folder-header-title.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";
import { CanvasCreateItems, type CanvasMenuActions } from "./list-menus.tsx";

export interface ListHeaderProps {
	collectionLabel: string;
	schemaReady?: boolean;
	folders: readonly Folder[];
	currentFolderId: string | null;
	breadcrumbs: readonly Folder[];
	view: "list" | "sheet";
	searchQuery: string;
	/** 지금 검색 · 필터에 맞는 글 수(폴더 행 제외). 읽는 중이면 없다. */
	count?: number;
	onSelectFolder: (folderId: string | null) => void;
	onSelectView: (view: "list" | "sheet") => void;
	canvasActions: CanvasMenuActions;
	onSearchSubmit: (value: string) => void;
}

/** 컬렉션 목록 상단 헤더: 좌측 제목·폴더 인라인 드롭다운(`글 ▾` / `글 › 안내 ▾`)과 글 수(`16편`), 우측 40px 툴바(상시 검색 · 보기 · `+ 새 글`). 언어 메뉴는 상태 줄에 선다. */
export function ListHeader({
	collectionLabel,
	schemaReady = true,
	folders,
	currentFolderId,
	breadcrumbs,
	view,
	searchQuery,
	count,
	onSelectFolder,
	onSelectView,
	canvasActions,
	onSearchSubmit,
}: ListHeaderProps) {
	const m = useMessages();
	const copy = usePublishCopy();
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
		count === undefined ? null : copy.count(count),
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
						<SplitButton
							size="md"
							onClick={() => canvasActions.onCreateEntry()}
							menuLabel={m.list.createMenu}
							menu={<CanvasCreateItems kind="menu" {...canvasActions} />}
						>
							<Icon icon={Plus} size="sm" />
							{m.list.createItem(collectionLabel)}
						</SplitButton>
					</div>
				) : (
					<div aria-hidden="true" className="h-8" />
				)
			}
		/>
	);
}
