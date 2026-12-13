import {
	Button,
	HeaderCrumbButton,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	PageHeader,
	SearchInput,
	SegmentedControl,
} from "@monti-cms/ui";
import {
	Check,
	ChevronDown,
	ChevronRight,
	Folder as FolderIcon,
	FolderRoot,
	LayoutGrid,
	List as ListIcon,
	Plus,
} from "lucide-react";
import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { FOLDER_TREE_OFFSET, flattenFolderTree } from "../model/rows.ts";

export interface ListHeaderProps {
	collectionLabel: string;
	schemaReady?: boolean;
	isLoading?: boolean;
	total: number;
	folders: readonly Folder[];
	currentFolderId: string | null;
	breadcrumbs: readonly Folder[];
	locales: readonly string[];
	selectedLocale: string;
	view: "list" | "sheet";
	searchQuery: string;
	sidebarToggle?: ReactNode;
	onSelectFolder: (folderId: string | null) => void;
	onSelectLocale: (locale: string) => void;
	onSelectView: (view: "list" | "sheet") => void;
	onCreateEntry: () => void;
	onSearchSubmit: (value: string) => void;
}

/** 컬렉션 목록 상단 헤더: 좌측 제목/폴더 브레드크럼 + 개수, 우측 40px 스쿼클 툴바(상시 검색 · 폴더 · 언어 · 보기 · 주홍 `+ 새 글`). */
export function ListHeader({
	collectionLabel,
	schemaReady = true,
	isLoading = false,
	total,
	folders,
	currentFolderId,
	breadcrumbs,
	locales,
	selectedLocale,
	view,
	searchQuery,
	sidebarToggle,
	onSelectFolder,
	onSelectLocale,
	onSelectView,
	onCreateEntry,
	onSearchSubmit,
}: ListHeaderProps) {
	const m = useMessages();
	const [draftQuery, setDraftQuery] = useState(searchQuery);

	useEffect(() => {
		setDraftQuery(searchQuery);
	}, [searchQuery]);

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSearchSubmit(draftQuery);
	};

	const handleSearchKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
		if (event.key === "Enter" && (event.nativeEvent.isComposing || event.keyCode === 229)) {
			event.preventDefault();
			return;
		}
		if (event.key !== "Escape") return;
		event.stopPropagation();
		setDraftQuery("");
		if (searchQuery.length > 0) onSearchSubmit("");
	};

	const isSearchingInFolder = searchQuery.trim().length > 0 && currentFolderId !== null;
	const currentFolder = folders.find((item) => item.id === currentFolderId);
	const orderedFolders = flattenFolderTree(folders);
	const lastCrumb = breadcrumbs.at(-1);
	const singleParentCrumb = breadcrumbs.length === 2 ? breadcrumbs[0] : undefined;
	const hiddenAncestors = breadcrumbs.length >= 3 ? breadcrumbs.slice(0, -1) : [];
	const trimCrumb = (name: string) => (name.length > 24 ? `${name.slice(0, 24).trimEnd()}…` : name);
	const displayCrumbName = lastCrumb ? trimCrumb(lastCrumb.name) : undefined;

	const titleNode = !schemaReady ? (
		""
	) : !lastCrumb || isSearchingInFolder ? (
		collectionLabel
	) : (
		<span className="inline-flex h-8 min-w-0 max-w-full items-center gap-0.5">
			<span className="shrink-0">
				<HeaderCrumbButton onClick={() => onSelectFolder(null)}>{collectionLabel}</HeaderCrumbButton>
			</span>
			{singleParentCrumb ? (
				<span className="inline-flex min-w-0 shrink items-center gap-0.5 text-muted">
					<Icon icon={ChevronRight} size="sm" />
					<HeaderCrumbButton onClick={() => onSelectFolder(singleParentCrumb.id)}>
						<span className="max-w-44 truncate" title={singleParentCrumb.name}>
							{trimCrumb(singleParentCrumb.name)}
						</span>
					</HeaderCrumbButton>
				</span>
			) : null}
			{hiddenAncestors.length > 0 ? (
				<span className="inline-flex shrink-0 items-center gap-0.5 text-muted">
					<Icon icon={ChevronRight} size="sm" />
					<Menu align="start" trigger={<HeaderCrumbButton aria-label={m.list.breadcrumbMore}>…</HeaderCrumbButton>}>
						{hiddenAncestors.map((crumb) => (
							<MenuItem key={crumb.id} onClick={() => onSelectFolder(crumb.id)}>
								<span className="text-muted">
									<Icon icon={FolderIcon} size="sm" />
								</span>
								<span className="max-w-52 truncate">{crumb.name}</span>
							</MenuItem>
						))}
					</Menu>
				</span>
			) : null}
			<span aria-hidden="true" className="shrink-0 text-muted">
				<Icon icon={ChevronRight} size="sm" />
			</span>
			<span className="min-w-0 max-w-md truncate ps-1.5" title={lastCrumb.name}>
				{displayCrumbName}
			</span>
		</span>
	);

	const metaNode = isLoading
		? undefined
		: isSearchingInFolder
			? `${m.list.count(total)} · ${m.list.searchScopeAll}`
			: m.list.count(total);

	return (
		<PageHeader
			beforeTitle={sidebarToggle}
			title={titleNode}
			meta={metaNode}
			actions={
				<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
					<form onSubmit={handleSubmit} onKeyDown={handleSearchKeyDown} className="w-65 min-w-44 max-w-full shrink">
						<SearchInput
							size="lg"
							maxLength={200}
							value={draftQuery}
							onValueChange={(next) => {
								setDraftQuery(next);
								if (next === "" && searchQuery !== "") onSearchSubmit("");
							}}
							placeholder={m.list.searchPlaceholder}
							aria-label={m.list.search}
							clearLabel={m.list.searchClose}
						/>
					</form>
					{folders.length > 0 ? (
						<Menu
							align="end"
							trigger={
								<Button variant="secondary" size="lg" aria-label={m.list.folderJumpLabel}>
									<span className="text-muted">
										<Icon icon={currentFolder && !isSearchingInFolder ? FolderIcon : FolderRoot} />
									</span>
									<span
										className="max-w-32 truncate"
										title={isSearchingInFolder ? m.list.searchScopeAll : currentFolder?.name}
									>
										{isSearchingInFolder ? m.list.folderRoot : currentFolder ? currentFolder.name : m.list.folderRoot}
									</span>
									<span className="text-muted">
										<Icon icon={ChevronDown} size="sm" />
									</span>
								</Button>
							}
						>
							<MenuItem onClick={() => onSelectFolder(null)}>
								<span className="text-muted">
									<Icon icon={FolderRoot} size="sm" />
								</span>
								<span className="flex-1">{m.list.folderRoot}</span>
								<span className="inline-flex w-4 shrink-0 justify-end">
									{currentFolderId === null ? <Icon icon={Check} size="sm" /> : null}
								</span>
							</MenuItem>
							<MenuSeparator />
							{orderedFolders.map(({ folder, depth, parentName }) => {
								const offset = FOLDER_TREE_OFFSET[Math.min(depth, FOLDER_TREE_OFFSET.length - 1)] ?? "";
								return (
									<MenuItem key={folder.id} onClick={() => onSelectFolder(folder.id)}>
										<span
											className={`flex min-w-0 flex-1 items-center gap-2 ${
												depth > 0 ? `${offset} border-divider border-s ps-2.5` : ""
											}`}
										>
											<span className="shrink-0 text-muted">
												<Icon icon={FolderIcon} size="sm" />
											</span>
											<span className="max-w-52 truncate" title={folder.name}>
												{folder.name}
											</span>
											{depth >= FOLDER_TREE_OFFSET.length && parentName ? (
												<span className="max-w-24 shrink-0 truncate text-muted text-type-caption" title={parentName}>
													{parentName}
												</span>
											) : null}
										</span>
										<span className="inline-flex w-4 shrink-0 justify-end">
											{folder.id === currentFolderId ? <Icon icon={Check} size="sm" /> : null}
										</span>
									</MenuItem>
								);
							})}
						</Menu>
					) : null}
					{locales.length > 1 ? (
						<Menu
							align="end"
							trigger={
								<Button variant="secondary" size="lg" aria-label={m.list.localeLabel}>
									<span>{localeName(selectedLocale, selectedLocale)}</span>
									<span className="text-muted">
										<Icon icon={ChevronDown} size="sm" />
									</span>
								</Button>
							}
						>
							{locales.map((code) => (
								<MenuItem key={code} onClick={() => onSelectLocale(code)}>
									<span className="flex flex-1 items-baseline gap-1.5 pe-4">
										<span>{localeName(code, code)}</span>
										<span className="font-mono text-muted text-type-caption">{code.toUpperCase()}</span>
									</span>
									<span className="inline-flex w-4 shrink-0 justify-end">
										{code === selectedLocale ? <Icon icon={Check} size="sm" /> : null}
									</span>
								</MenuItem>
							))}
						</Menu>
					) : null}
					<SegmentedControl
						size="lg"
						iconOnly
						aria-label={m.list.viewMode}
						value={view}
						onValueChange={(next) => onSelectView(next as "list" | "sheet")}
						options={[
							{ value: "list", label: <Icon icon={ListIcon} />, ariaLabel: m.list.viewList },
							{ value: "sheet", label: <Icon icon={LayoutGrid} />, ariaLabel: m.list.viewSheet },
						]}
					/>
					<Button variant="primary" size="lg" onClick={onCreateEntry}>
						<Icon icon={Plus} />
						{m.list.create}
					</Button>
				</div>
			}
		/>
	);
}
