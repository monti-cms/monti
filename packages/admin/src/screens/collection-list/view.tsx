import {
	Button,
	Checkbox,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	MontiMotion,
	type PublishStatus,
	SegmentedControl,
	Select,
	SplitButton,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/shared-ui";
import { BulkActionBar, EmptyState, LocaleBadge, SearchInput } from "@monti-cms/ui";
import {
	ArrowDown,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Ellipsis,
	Folder,
	FolderOpen,
	Plus,
	Trash2,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { useMessages } from "../../i18n/i18n.tsx";

/** 빠른 상태 거르기: 전체, 또는 원문 언어의 발행 상태 하나. */
export type StatusFilter = "all" | PublishStatus;

export type PageSize = 25 | 50 | 100;

/** 목록의 한 줄(글 하나). */
export interface ListRow {
	id: string;
	title: string;
	slug: string | null;
	/** 제목을 누르면 가는 편집 화면의 주소(`#/c/posts/…`). */
	href: string;
	/** `columns`의 차례대로 놓이는 칸의 글자(태그 · 글쓴이 또는 이름 · 역할 같은 주요 칸). */
	cells: readonly string[];
	/** 언어마다의 발행 상태. 첫 언어가 원문이다. */
	locales: readonly { code: string; status: PublishStatus }[];
	updated: string;
}

/** 지금 폴더 안의 폴더 한 줄. */
interface ListFolder {
	id: string;
	name: string;
	count: number;
}

/** 일괄 작업. */
export type BulkAction = { kind: "publish" | "unpublish" | "trash" } | { kind: "move"; folder: string | null };

export interface CollectionListViewProps {
	title: string;
	/** 컬렉션의 글 수(머리의 `26편`). */
	total: number;
	query: string;
	onQueryChange: (query: string) => void;
	status: StatusFilter;
	/** 지금 범위에서 상태마다의 글 수. */
	statusCounts: Readonly<Record<StatusFilter, number>>;
	onStatusChange: (status: StatusFilter) => void;
	/** 폴더 길: 컬렉션(맨 앞, id `null`)부터 지금 폴더까지. 맨 위에 있으면 한 칸이다. */
	path: readonly { id: string | null; name: string }[];
	onFolderOpen: (folder: string | null) => void;
	/** 지금 폴더 안의 폴더. 거르는 중에는 비운다. */
	folders: readonly ListFolder[];
	/** 제목 뒤 칸들의 머리 이름. */
	columns: readonly string[];
	rows: readonly ListRow[];
	/** 거르기(찾는 말 · 상태)가 켜져 있는지. 0줄일 때의 빈 상태가 달라진다. */
	filtered: boolean;
	onClearFilters: () => void;
	/** 새 글을 시작할 템플릿 이름들. */
	templates: readonly string[];
	onCreate: (template?: string) => void;
	/** 옮겨 갈 수 있는 폴더(`폴더로 옮기기`). */
	moveTargets: readonly { id: string; name: string }[];
	onBulk: (action: BulkAction, ids: readonly string[]) => void;
	/** 이 쪽의 범위(1부터)와 전체 수. */
	range: { from: number; to: number; total: number };
	page: number;
	pages: number;
	onPageChange: (page: number) => void;
	pageSize: PageSize;
	onPageSizeChange: (size: PageSize) => void;
	/** 머리 끝 칸: Monti AI 알약. */
	headerEnd?: ReactNode;
}

/** 가리키거나 고른 줄에서만 보이는 것(주소 · 더보기). */
const ON_ROW = "invisible in-data-[state=selected]:visible in-[[data-slot=table-row]:hover]:visible";

const PAGE_SIZES: readonly PageSize[] = [25, 50, 100];
const isPageSize = (value: number): value is PageSize => PAGE_SIZES.some((size) => size === value);
const isStatus = (value: string): value is StatusFilter =>
	value === "all" || value === "draft" || value === "changed" || value === "published";

/**
 * 컬렉션 목록: 머리(제목 · 글 수 · 찾기 · `+ 새 글` · Monti AI), 빠른 상태 거르기, 폴더 길, 폴더 줄과 글 표,
 * 고르면 아래에 뜨는 일괄 작업 막대, 바닥의 범위와 쪽 넘기기. 글이 없으면 빈 상태가 선다.
 */
export function CollectionListView(props: CollectionListViewProps) {
	const t = useMessages().list;
	const { rows, folders } = props;
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
	// 쪽이 바뀌어 보이지 않는 줄은 고른 것에서 뺀다.
	const chosen = rows.filter((row) => picked.has(row.id)).map((row) => row.id);
	const all = rows.length > 0 && chosen.length === rows.length;
	const pick = (id: string, on: boolean) =>
		setPicked((prev) => {
			const next = new Set(prev);
			if (on) next.add(id);
			else next.delete(id);
			return next;
		});
	const bulk = (action: BulkAction) => {
		props.onBulk(action, chosen);
		setPicked(new Set());
	};
	const empty = rows.length === 0 && folders.length === 0;
	return (
		<div className="relative flex h-full min-h-0 flex-col gap-4 overflow-y-auto px-8 pt-6">
			<Header {...props} />
			<SegmentedControl
				aria-label={t.filter}
				value={props.status}
				onValueChange={(value) => {
					if (isStatus(value)) props.onStatusChange(value);
				}}
				options={(["all", "published", "changed", "draft"] as const).map((value) => ({
					value,
					label: (
						<span className="inline-flex items-center gap-1.5">
							{t[value]}
							<span className="text-muted tabular-nums">{props.statusCounts[value]}</span>
						</span>
					),
				}))}
			/>
			{props.path.length > 1 ? <FolderPath path={props.path} onOpen={props.onFolderOpen} /> : null}
			{empty ? (
				<Empty filtered={props.filtered} onClear={props.onClearFilters} onCreate={() => props.onCreate()} />
			) : (
				<div className="pb-14">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										aria-label={t.selectAll}
										checked={all}
										indeterminate={chosen.length > 0 && !all}
										disabled={rows.length === 0}
										onCheckedChange={(on) => setPicked(new Set(on ? rows.map((row) => row.id) : []))}
									/>
								</TableHead>
								<TableHead grow>{t.columns.title}</TableHead>
								{props.columns.map((column) => (
									<TableHead key={column}>{column}</TableHead>
								))}
								<TableHead>{t.columns.locales}</TableHead>
								<TableHead>
									<span className="inline-flex items-center gap-1">
										<Icon icon={ArrowDown} size="sm" />
										{t.columns.updated}
									</span>
								</TableHead>
								<TableHead compact />
							</TableRow>
						</TableHeader>
						<TableBody>
							{folders.map((folder) => (
								<FolderRow
									key={folder.id}
									folder={folder}
									span={props.columns.length + 4}
									onOpen={() => props.onFolderOpen(folder.id)}
								/>
							))}
							{rows.map((row) => (
								<EntryRow
									key={row.id}
									row={row}
									picked={picked.has(row.id)}
									onPick={(on) => pick(row.id, on)}
									onTrash={() => props.onBulk({ kind: "trash" }, [row.id])}
								/>
							))}
						</TableBody>
					</Table>
				</div>
			)}
			<Footer {...props} />
			<div className="pointer-events-none sticky bottom-6 -mt-14 flex justify-center *:pointer-events-auto">
				<BulkActionBar count={chosen.length} onClear={() => setPicked(new Set())} clearLabel={t.bulk.clear}>
					<Menu
						trigger={
							<Button variant="quiet">
								{t.bulk.move} <Icon icon={ChevronDown} />
							</Button>
						}
					>
						{props.moveTargets.map((target) => (
							<MenuItem key={target.id} onClick={() => bulk({ kind: "move", folder: target.id })}>
								{target.name}
							</MenuItem>
						))}
						{props.moveTargets.length > 0 ? <MenuSeparator /> : null}
						<MenuItem onClick={() => bulk({ kind: "move", folder: null })}>{props.path[0]?.name}</MenuItem>
					</Menu>
					<Button variant="quiet" onClick={() => bulk({ kind: "publish" })}>
						{t.bulk.publish}
					</Button>
					<Button variant="quiet" onClick={() => bulk({ kind: "unpublish" })}>
						{t.bulk.unpublish}
					</Button>
					<Button variant="danger" onClick={() => bulk({ kind: "trash" })}>
						<Icon icon={Trash2} />
						{t.bulk.toTrash}
					</Button>
				</BulkActionBar>
			</div>
		</div>
	);
}

function Header({ title, total, query, onQueryChange, templates, onCreate, headerEnd }: CollectionListViewProps) {
	const t = useMessages().list;
	return (
		<header className="flex items-center justify-between gap-4">
			<h1 className="m-0 flex min-w-0 items-baseline gap-3 text-type-title">
				<span className="truncate">{title}</span>
				<span className="flex-none text-muted text-type-body tabular-nums">{t.count(total)}</span>
			</h1>
			<div className="flex flex-none items-center gap-3">
				<div className="w-60">
					<SearchInput size="lg" value={query} onValueChange={onQueryChange} placeholder={t.search} />
				</div>
				<SplitButton
					onClick={() => onCreate()}
					menuLabel={t.createMenu}
					menu={templates.map((name) => (
						<MenuItem key={name} onClick={() => onCreate(name)}>
							{t.fromTemplate(name)}
						</MenuItem>
					))}
				>
					<Icon icon={Plus} />
					{t.create}
				</SplitButton>
				{headerEnd ? (
					<>
						<span aria-hidden="true" className="h-4.5 w-px flex-none bg-border" />
						{headerEnd}
					</>
				) : null}
			</div>
		</header>
	);
}

/** 폴더 길: 앞 칸들은 눌러 올라가고, 마지막 칸은 지금 폴더다. */
function FolderPath({
	path,
	onOpen,
}: {
	path: CollectionListViewProps["path"];
	onOpen: (folder: string | null) => void;
}) {
	const t = useMessages().list;
	return (
		<nav aria-label={t.path}>
			<ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-label text-type-body">
				{path.map((step, index) =>
					index === path.length - 1 ? (
						<li
							key={step.id ?? "root"}
							aria-current="page"
							className="flex items-center gap-1.5 px-1 font-semibold text-ink"
						>
							<Icon icon={FolderOpen} />
							{step.name}
						</li>
					) : (
						<li key={step.id ?? "root"} className="flex items-center gap-1">
							<Button variant="quiet" size="sm" onClick={() => onOpen(step.id)}>
								{index === 0 ? <Icon icon={ChevronLeft} /> : null}
								{step.name}
							</Button>
							<Icon icon={ChevronRight} size="sm" />
						</li>
					),
				)}
			</ol>
		</nav>
	);
}

function FolderRow({ folder, span, onOpen }: { folder: ListFolder; span: number; onOpen: () => void }) {
	return (
		<TableRow>
			<TableCell compact />
			<TableCell colSpan={span}>
				<button
					type="button"
					onClick={onOpen}
					className="-ms-1.5 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-1.5 font-sans font-semibold text-ink text-type-body outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2"
				>
					<Icon icon={Folder} />
					{folder.name}
					<span className="font-normal text-muted text-type-caption tabular-nums">{folder.count}</span>
				</button>
			</TableCell>
		</TableRow>
	);
}

function EntryRow({
	row,
	picked,
	onPick,
	onTrash,
}: {
	row: ListRow;
	picked: boolean;
	onPick: (on: boolean) => void;
	onTrash: () => void;
}) {
	const t = useMessages().list;
	const title = row.title || t.untitled;
	return (
		<TableRow selected={picked}>
			<TableCell compact>
				<Checkbox aria-label={t.select(title)} checked={picked} onCheckedChange={onPick} />
			</TableCell>
			<TableCell grow>
				<span className="flex min-w-0 items-center gap-2">
					<a
						href={row.href}
						data-untitled={row.title === "" || undefined}
						className="min-w-0 truncate rounded-xs font-semibold text-ink no-underline outline-none hover:underline focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2 data-untitled:font-normal data-untitled:text-muted"
					>
						{title}
					</a>
					<span className={`min-w-0 truncate text-muted text-type-caption ${ON_ROW}`}>{row.slug ?? t.noSlug}</span>
				</span>
			</TableCell>
			{row.cells.map((cell, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: 칸의 자리가 열이다.
				<TableCell key={index}>
					<span className="text-label">{cell}</span>
				</TableCell>
			))}
			<TableCell>
				<LocaleBadge locales={row.locales} />
			</TableCell>
			<TableCell>
				<span className="text-label tabular-nums">{row.updated}</span>
			</TableCell>
			<TableCell compact>
				<span className={ON_ROW}>
					<Menu
						align="end"
						trigger={
							<Button variant="quiet" size="sm" iconOnly aria-label={t.more}>
								<Icon icon={Ellipsis} />
							</Button>
						}
					>
						<MenuItem danger onClick={onTrash}>
							{t.toTrash}
						</MenuItem>
					</Menu>
				</span>
			</TableCell>
		</TableRow>
	);
}

function Empty({ filtered, onClear, onCreate }: { filtered: boolean; onClear: () => void; onCreate: () => void }) {
	const t = useMessages().list;
	const copy = filtered ? t.noMatch : t.empty;
	return (
		<div className="flex flex-col items-center gap-4 py-16">
			<MontiMotion variant="logo" state="waiting" size="md" />
			<EmptyState
				title={copy.title}
				description={copy.description}
				action={
					filtered ? (
						<Button variant="secondary" size="sm" onClick={onClear}>
							{t.noMatch.clear}
						</Button>
					) : (
						<Button variant="primary" size="sm" onClick={onCreate}>
							<Icon icon={Plus} />
							{t.create}
						</Button>
					)
				}
			/>
		</div>
	);
}

function Footer({ range, page, pages, onPageChange, pageSize, onPageSizeChange }: CollectionListViewProps) {
	const t = useMessages().list;
	if (range.total === 0) return null;
	return (
		<footer className="flex items-center gap-3 pb-6 text-label text-type-label">
			<span className="tabular-nums">{t.range(range.from, range.to, range.total)}</span>
			<Select
				size="sm"
				aria-label={t.pageSize}
				value={String(pageSize)}
				onValueChange={(value) => {
					const size = Number(value);
					if (isPageSize(size)) onPageSizeChange(size);
				}}
				options={PAGE_SIZES.map((size) => ({ value: String(size), label: t.perPage(size) }))}
			/>
			<span className="ms-auto flex items-center gap-1">
				<Button
					variant="quiet"
					size="sm"
					iconOnly
					aria-label={t.previous}
					disabled={page <= 1}
					onClick={() => onPageChange(page - 1)}
				>
					<Icon icon={ChevronLeft} />
				</Button>
				<span className="px-1 tabular-nums">
					{page} / {pages}
				</span>
				<Button
					variant="quiet"
					size="sm"
					iconOnly
					aria-label={t.next}
					disabled={page >= pages}
					onClick={() => onPageChange(page + 1)}
				>
					<Icon icon={ChevronRight} />
				</Button>
			</span>
		</footer>
	);
}
