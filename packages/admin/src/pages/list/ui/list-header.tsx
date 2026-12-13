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
	Tooltip,
} from "@monti-cms/ui";
import {
	Check,
	ChevronDown,
	ChevronRight,
	FileText,
	Folder as FolderIcon,
	LayoutGrid,
	List as ListIcon,
	Plus,
	Search,
} from "lucide-react";
import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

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
	aiLauncher?: ReactNode;
	onSelectFolder: (folderId: string | null) => void;
	onSelectLocale: (locale: string) => void;
	onSelectView: (view: "list" | "sheet") => void;
	onCreateEntry: () => void;
	onSearchSubmit: (value: string) => void;
}

const TREE_OFFSET = ["", "ms-2", "ms-5", "ms-8"] as const;

interface FolderTreeRow {
	folder: Folder;
	depth: number;
	parentName?: string;
}

function flattenFolderTree(folders: readonly Folder[]): FolderTreeRow[] {
	const byId = new Map(folders.map((item) => [item.id, item]));
	const result: FolderTreeRow[] = [];
	const visited = new Set<string>();
	const visit = (parentId: string | null, depth: number) => {
		for (const folder of folders) {
			if (folder.parent_id !== parentId || visited.has(folder.id)) continue;
			visited.add(folder.id);
			const parentName = folder.parent_id ? byId.get(folder.parent_id)?.name : undefined;
			result.push({ folder, depth, parentName });
			visit(folder.id, depth + 1);
		}
	};
	visit(null, 0);
	for (const folder of folders) {
		if (!visited.has(folder.id)) result.push({ folder, depth: 0 });
	}
	return result;
}

/** 컬렉션 목록 상단 헤더: 좌측 제목/폴더 브레드크럼 + 개수, 우측 평면 알약 툴바(폴더 · 언어 · 보기 · `+` · 펼침 검색 · AI). */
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
	aiLauncher,
	onSelectFolder,
	onSelectLocale,
	onSelectView,
	onCreateEntry,
	onSearchSubmit,
}: ListHeaderProps) {
	const m = useMessages();
	const [searchOpen, setSearchOpen] = useState(searchQuery.length > 0);
	const [draftQuery, setDraftQuery] = useState(searchQuery);

	useEffect(() => {
		setDraftQuery(searchQuery);
		if (searchQuery.length > 0) setSearchOpen(true);
	}, [searchQuery]);

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSearchSubmit(draftQuery);
	};

	const handleSearchKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
		if (event.key !== "Escape") return;
		event.stopPropagation();
		setDraftQuery("");
		if (searchQuery.length > 0) onSearchSubmit("");
		setSearchOpen(false);
	};

	const currentFolder = folders.find((item) => item.id === currentFolderId);
	const orderedFolders = flattenFolderTree(folders);
	const lastCrumb = breadcrumbs.at(-1);
	const hiddenAncestors = breadcrumbs.length >= 2 ? breadcrumbs.slice(0, -1) : [];

	const titleNode = !schemaReady ? (
		""
	) : !lastCrumb ? (
		collectionLabel
	) : (
		<span className="inline-flex h-8 min-w-0 max-w-full items-center gap-1">
			<span className="-ms-1.5 shrink-0">
				<HeaderCrumbButton onClick={() => onSelectFolder(null)}>{collectionLabel}</HeaderCrumbButton>
			</span>
			{hiddenAncestors.length > 0 ? (
				<span className="inline-flex shrink-0 items-center gap-1 text-muted">
					<Icon icon={ChevronRight} size="sm" />
					<Menu align="start" trigger={<HeaderCrumbButton aria-label={m.list.folderJumpLabel}>…</HeaderCrumbButton>}>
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
			<span className="min-w-0 truncate" title={lastCrumb.name}>
				{lastCrumb.name}
			</span>
		</span>
	);

	return (
		<PageHeader
			beforeTitle={sidebarToggle}
			title={titleNode}
			meta={isLoading ? undefined : m.list.count(total)}
			actions={
				<div className="flex items-center gap-1.5">
					{folders.length > 0 ? (
						<Menu
							align="end"
							trigger={
								<Button variant="secondary" aria-label={m.list.folderJumpLabel}>
									<span className="text-muted">
										<Icon icon={FolderIcon} size="sm" />
									</span>
									<span className="max-w-32 truncate" title={currentFolder?.name}>
										{currentFolder ? currentFolder.name : m.list.folderButton}
									</span>
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							<MenuItem onClick={() => onSelectFolder(null)}>
								<span className="text-muted">
									<Icon icon={FileText} size="sm" />
								</span>
								<span className="flex-1">{m.list.folderRoot}</span>
								<span className="inline-flex w-4 shrink-0 justify-end">
									{currentFolderId === null ? <Icon icon={Check} size="sm" /> : null}
								</span>
							</MenuItem>
							<MenuSeparator />
							{orderedFolders.map(({ folder, depth, parentName }) => {
								const offset = TREE_OFFSET[Math.min(depth, TREE_OFFSET.length - 1)] ?? "";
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
											{depth >= TREE_OFFSET.length && parentName ? (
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
								<Button variant="secondary" aria-label={m.list.localeLabel}>
									<span>{localeName(selectedLocale, selectedLocale)}</span>
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							{locales.map((code) => (
								<MenuItem key={code} onClick={() => onSelectLocale(code)}>
									<span className="flex-1 pe-3">{localeName(code, code)}</span>
									<span className="font-mono text-muted text-type-caption">{code.toUpperCase()}</span>
									<span className="inline-flex w-4 shrink-0 justify-end">
										{code === selectedLocale ? <Icon icon={Check} size="sm" /> : null}
									</span>
								</MenuItem>
							))}
						</Menu>
					) : null}
					<SegmentedControl
						size="sm"
						iconOnly
						aria-label={m.list.viewMode}
						value={view}
						onValueChange={(next) => onSelectView(next as "list" | "sheet")}
						options={[
							{ value: "list", label: <Icon icon={ListIcon} size="sm" />, ariaLabel: m.list.viewList },
							{ value: "sheet", label: <Icon icon={LayoutGrid} size="sm" />, ariaLabel: m.list.viewSheet },
						]}
					/>
					<Tooltip label={m.list.create}>
						<Button variant="secondary" iconOnly aria-label={m.list.create} onClick={onCreateEntry}>
							<Icon icon={Plus} size="sm" />
						</Button>
					</Tooltip>
					{searchOpen ? (
						<form onSubmit={handleSubmit} onKeyDown={handleSearchKeyDown} className="w-52">
							<SearchInput
								size="sm"
								shape="pill"
								autoFocus
								maxLength={200}
								value={draftQuery}
								onBlur={() => {
									if (draftQuery.trim().length === 0 && searchQuery.length === 0) setSearchOpen(false);
								}}
								onValueChange={(next) => {
									setDraftQuery(next);
									if (next === "" && searchQuery !== "") onSearchSubmit("");
								}}
								placeholder={m.list.searchPlaceholder}
								aria-label={m.list.search}
								clearLabel={m.list.searchClose}
							/>
						</form>
					) : (
						<Tooltip label={m.list.search}>
							<Button variant="secondary" iconOnly aria-label={m.list.search} onClick={() => setSearchOpen(true)}>
								<Icon icon={Search} size="sm" />
							</Button>
						</Tooltip>
					)}
				</div>
			}
			trailing={aiLauncher}
		/>
	);
}
