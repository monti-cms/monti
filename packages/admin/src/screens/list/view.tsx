import {
	BulkBar,
	Button,
	type Column,
	DataTable,
	FilterBar,
	type FilterChip,
	Icon,
	Input,
	LocaleList,
	Menu,
	MenuItem,
	MenuSeparator,
	PageColumn,
	PageHeader,
	SortHeader,
	SplitButton,
	StatusLabel,
	type StatusTone,
	TableEmpty,
	TableFooter,
	TitleCell,
} from "@monti-cms/shared-ui";
import { ChevronDown, ChevronLeft, ChevronRight, FilePlus, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../i18n/i18n.tsx";

/** 목록의 한 줄(화면이 보이는 값만). */
export interface ListRow {
	id: string;
	title: string;
	slug: string | null;
	href: string;
	status: StatusTone;
	/** 스키마의 관계 · 고르기 필드 값(열 id → 보이는 글). */
	cells: Record<string, string>;
	locales: { code: string; changed: boolean }[];
	updated: string;
}

export interface ListViewProps {
	title: string;
	/** 스키마의 관계 · 고르기 필드 열(id, 머리). */
	fieldColumns: readonly { id: string; header: string }[];
	/** 제목 필드가 `title`이 아니면 "이름". */
	titleHeader: "title" | "name";
	folders: readonly { id: string; name: string; href: string }[];
	rows: readonly ListRow[];
	total: number;
	page: number;
	pages: number;
	pageSize: 25 | 50 | 100;
	onPageSize: (size: 25 | 50 | 100) => void;
	onPage: (page: number) => void;
	filters: readonly FilterChip[];
	onRemoveFilter: (id: string) => void;
	onClearFilters: () => void;
	query?: string;
	onQuery: (q: string | undefined) => void;
	/** 컬렉션에 글이 하나도 없음. */
	empty: boolean;
	onNew?: () => void;
	templates: readonly { id: string; name: string }[];
	folderTargets: readonly { id: string; name: string }[];
}

/** 컬렉션 목록: 머리(제목 · 수 · 검색 · 새 글), 걸러내기 칩, 폴더 행과 글 행, 아래 쪽 정보, 고르면 뜨는 막대. */
export function ListView(props: ListViewProps) {
	const t = useMessages().screens.list;
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [searching, setSearching] = useState(props.query !== undefined);
	const columns: Column<ListRow>[] = [
		{ id: "status", header: t.status, width: "108px", render: (row) => <StatusLabel tone={row.status} /> },
		{
			id: "title",
			header: props.titleHeader === "title" ? t.title : t.name,
			render: (row) => (
				<TitleCell title={row.title} href={row.href} note={row.slug ?? undefined} untitled={t.untitled} />
			),
		},
		...props.fieldColumns.map((column) => ({
			id: column.id,
			header: column.header,
			width: "152px",
			render: (row: ListRow) => row.cells[column.id] ?? "",
		})),
		{ id: "locales", header: t.locales, width: "124px", render: (row) => <LocaleList items={row.locales} /> },
		{
			id: "updated",
			header: <SortHeader direction="desc">{t.updated}</SortHeader>,
			width: "112px",
			align: "end",
			render: (row) => row.updated,
		},
	];
	const from = props.total === 0 ? 0 : (props.page - 1) * props.pageSize + 1;
	const to = Math.min(props.total, props.page * props.pageSize);
	return (
		<PageColumn>
			<PageHeader title={props.title} count={t.count(props.total)}>
				{searching ? (
					<Input
						aria-label={t.search}
						placeholder={t.searchPlaceholder}
						defaultValue={props.query}
						autoFocus
						onKeyDown={(event) => {
							if (event.key === "Enter") props.onQuery(event.currentTarget.value.trim() || undefined);
							if (event.key === "Escape") {
								setSearching(false);
								props.onQuery(undefined);
							}
						}}
					/>
				) : (
					<Button variant="quiet" onClick={() => setSearching(true)}>
						<Icon icon={Search} />
						{t.search}
					</Button>
				)}
				<SplitButton
					label={props.empty ? t.newEntry : t.newEntry}
					icon={Plus}
					onClick={props.onNew}
					menuLabel={t.newMenu}
					menu={props.templates.map((template) => (
						<MenuItem key={template.id}>
							<Icon icon={FilePlus} />
							{template.name}
						</MenuItem>
					))}
				/>
			</PageHeader>
			{props.filters.length > 0 ? (
				<FilterBar chips={props.filters} onRemove={props.onRemoveFilter} addLabel={t.addFilter} />
			) : null}
			{props.empty ? (
				<TableEmpty title={t.emptyTitle} description={t.emptyBody}>
					<Button variant="primary" onClick={props.onNew}>
						<Icon icon={Plus} />
						{t.newEntry}
					</Button>
				</TableEmpty>
			) : (
				<>
					<DataTable
						aria-label={props.title}
						columns={columns}
						rows={props.rows}
						getKey={(row) => row.id}
						selected={selected}
						onSelectedChange={setSelected}
						folders={props.folders}
						folderColumn="title"
						actionsHeader={
							<Button iconOnly size="sm" variant="quiet" aria-label={t.addColumn}>
								<Icon icon={Plus} />
							</Button>
						}
						rowActions={(row) => (
							<Menu
								align="end"
								trigger={
									<Button iconOnly size="sm" variant="quiet" aria-label={t.more}>
										<Icon icon={MoreHorizontal} />
									</Button>
								}
							>
								<MenuItem onClick={() => window.location.assign(row.href)}>{t.open}</MenuItem>
								<MenuItem>{t.duplicate}</MenuItem>
								<MenuSeparator />
								<MenuItem danger>{t.toTrash}</MenuItem>
							</Menu>
						)}
					/>
					{props.rows.length === 0 && props.folders.length === 0 ? (
						<TableEmpty title={t.noMatchTitle} description={t.noMatchBody}>
							<Button onClick={props.onClearFilters}>{t.clearFilters}</Button>
						</TableEmpty>
					) : (
						<TableFooter>
							<span>{t.range(from, to, props.total)}</span>
							<Menu
								trigger={
									<Button variant="quiet" size="xs">
										{t.perPage(props.pageSize)}
										<Icon icon={ChevronDown} size="sm" />
									</Button>
								}
							>
								{([25, 50, 100] as const).map((size) => (
									<MenuItem key={size} onClick={() => props.onPageSize(size)}>
										{t.perPage(size)}
									</MenuItem>
								))}
							</Menu>
							{props.pages > 1 ? (
								<span className="monti-table-footer-pager">
									<Button
										iconOnly
										size="sm"
										variant="quiet"
										aria-label={t.previous}
										disabled={props.page <= 1}
										onClick={() => props.onPage(props.page - 1)}
									>
										<Icon icon={ChevronLeft} />
									</Button>
									<span>
										{props.page} / {props.pages}
									</span>
									<Button
										iconOnly
										size="sm"
										variant="quiet"
										aria-label={t.next}
										disabled={props.page >= props.pages}
										onClick={() => props.onPage(props.page + 1)}
									>
										<Icon icon={ChevronRight} />
									</Button>
								</span>
							) : null}
						</TableFooter>
					)}
				</>
			)}
			{selected.size > 0 ? (
				<div className="monti-bulkbar-dock">
					<BulkBar count={selected.size}>
						<Menu
							trigger={
								<Button variant="quiet" size="sm">
									{t.moveToFolder}
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							{props.folderTargets.map((folder) => (
								<MenuItem key={folder.id}>{folder.name}</MenuItem>
							))}
						</Menu>
						<Button variant="quiet" size="sm">
							{t.publish}
						</Button>
						<Button variant="quiet" size="sm">
							{t.unpublish}
						</Button>
						<Button variant="danger" size="sm">
							<Icon icon={Trash2} />
							{t.toTrash}
						</Button>
						<span className="monti-bulkbar-divider" />
						<Button variant="quiet" size="sm" onClick={() => setSelected(new Set())}>
							{t.clearSelection}
						</Button>
					</BulkBar>
				</div>
			) : null}
		</PageColumn>
	);
}
