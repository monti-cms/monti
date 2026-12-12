import {
	AlertDialog,
	BulkBar,
	Button,
	DropdownMenu,
	Empty,
	EmptyStep,
	HeadEnd,
	IconButton,
	ListFooter,
	MenuItem,
	MenuSub,
	NoMatchRow,
	PageColumn,
	PageHeader,
	PagePath,
	PageSizeMenu,
	Pagination,
	SearchBox,
	SelectAll,
	Separator,
	SplitButton,
	Table,
	TableBody,
	TableHeader,
	Text,
	TextButton,
	toast,
} from "@monti-cms/shared-ui";
import { Add, Folder as FolderIcon, Search, TrashCan } from "@monti-cms/shared-ui/icons";
import { type FocusEvent, type KeyboardEvent, useRef, useState } from "react";
import type { ListSearch } from "../../app/search.ts";
import type { Entry, Folder } from "../../data/types.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import { AssistantSlot } from "../../slots/slots.tsx";
import type { ListColumn } from "./columns.ts";
import { ColumnHead, type ValueOption } from "./head.tsx";
import { EntryRow, type FolderChoice, FolderRow, type RowContext } from "./rows.tsx";

type PageSize = 25 | 50 | 100;
const PAGE_SIZES: readonly PageSize[] = [25, 50, 100];
const CHECK = 34;
const END = 46;

export interface ListViewProps {
	/** 컬렉션의 보이는 이름("글"). 맨 위에서는 제목이고, 폴더 안에서는 경로의 첫 칸이다. */
	collectionLabel: string;
	/** 연 폴더까지의 길(맨 위 폴더부터 연 폴더까지). 비었으면 맨 위. */
	path: readonly Folder[];
	/** 표 맨 위의 폴더 행(찾거나 거르는 동안은 빈다). */
	folders: readonly Folder[];
	/** 이 쪽의 글. */
	entries: readonly Entry[];
	/** 조건에 맞는 글 수(core `ListResult.total`). */
	total: number;
	/** 조건 없이 이 컬렉션의 글 수: 거르는 동안 제목 옆에 "5 / 26편". */
	collectionTotal: number;
	page: number;
	pages: number;
	pageSize: PageSize;
	onPageSize: (size: PageSize) => void;
	/** 주소에 남는 상태(거르기, 찾기, 정렬, 쪽). */
	state: ListSearch;
	onState: (next: ListSearch) => void;
	/** 보이는 열(차례대로)과 숨긴 열. */
	columns: readonly ListColumn[];
	hiddenColumns: readonly ListColumn[];
	/** 끌어 바꾼 열 너비(없으면 열 종류의 너비). */
	widths: Readonly<Record<string, number>>;
	onWidth: (id: string, value: number | undefined) => void;
	onShowColumn: (id: string) => void;
	onHideColumn: (id: string) => void;
	/** 관계 열의 거를 값(필드 → 글). */
	relationOptions: Readonly<Record<string, readonly ValueOption[]>>;
	/** 관계 값의 이름(가리키는 글 id → 제목). */
	names: Readonly<Record<string, string>>;
	locales: readonly { code: string; name: string }[];
	folderTree: readonly FolderChoice[];
	templates: readonly { id: string; name: string }[];
	/** 데모의 "지금": 날짜를 짧게 쓰는 기준. */
	now: Date;
	entryHref: (id: string) => string;
	folderHref: (id: string | null) => string;
	onNew: (template?: string) => void;
	onMove: (ids: readonly string[], folder: string | null) => void;
	onPublish: (ids: readonly string[]) => void;
	onUnpublish: (ids: readonly string[]) => void;
	/** 휴지통으로 옮기고 되돌리는 함수를 돌려준다. */
	onTrash: (ids: readonly string[]) => () => void;
	onTrashFolder: (id: string) => () => void;
	/** 처음 고른 글(스토리). */
	defaultSelected?: readonly string[];
	/** 처음부터 열린 검색(스토리). */
	defaultSearchOpen?: boolean;
}

/** 걸린 거르기 수(검색어는 세지 않는다: 검색 상자에 남는다). */
const filterCount = (state: ListSearch) =>
	[state.status, state.locale, state.date].filter(Boolean).length + Object.keys(state.rel ?? {}).length;

/**
 * 글 목록(#564 `screens/list.tsx`): 잉크 선 아래의 머리, 열 이름 줄(거르기 · 정렬은 열 메뉴, 켜진 필터는 이름 자리의 칩),
 * 폴더 행과 글 행, 표 아래 줄(범위 · 쪽 크기 · 쪽 넘기기), 고른 동안 페이지 아래에 뜨는 일괄 막대.
 */
export function ListView(props: ListViewProps) {
	const t = useMessages().list;
	const { state, onState, entries, columns, widths, path, folders, total, collectionTotal, page, pages, pageSize } =
		props;

	// 고른 것은 지금 쪽의 글에만 남는다(쪽이나 거르기가 바뀌면 없는 글은 빠진다).
	const [picked, setPicked] = useState<readonly string[]>(props.defaultSelected ?? []);
	const selected = picked.filter((id) => entries.some((entry) => entry.id === id));
	const pick = (id: string, on: boolean) =>
		setPicked((current) => (on ? [...current, id] : current.filter((each) => each !== id)));
	const selectedEntries = entries.filter((entry) => selected.includes(entry.id));

	const [asking, setAsking] = useState<{ ids: readonly string[]; published: number } | { folder: Folder } | null>(null);
	const trashNow = (ids: readonly string[]) => {
		const undo = props.onTrash(ids);
		setPicked((current) => current.filter((id) => !ids.includes(id)));
		toast(t.trashed, { action: { label: t.undo, onClick: undo } });
	};
	const askTrash = (ids: readonly string[]) => {
		const published = entries.filter(
			(entry) => ids.includes(entry.id) && entry.locales[entry.source_locale] !== "draft",
		).length;
		if (published > 0) setAsking({ ids, published });
		else trashNow(ids);
	};
	const trashFolderNow = (folder: Folder) => {
		const undo = props.onTrashFolder(folder.id);
		toast(t.trashed, { action: { label: t.undo, onClick: undo } });
	};

	const ctx: RowContext = {
		columns,
		now: props.now,
		names: props.names,
		localeName: (code) => props.locales.find((locale) => locale.code === code)?.name ?? code,
		entryHref: props.entryHref,
		folderHref: props.folderHref,
		folderTree: props.folderTree,
		onMove: (ids, folder) => {
			props.onMove(ids, folder);
			const name = folder === null ? t.top : (props.folderTree.find((each) => each.id === folder)?.name ?? "");
			toast(t.moved(ids.length, name));
		},
		onPublish: (ids) => {
			props.onPublish(ids);
			toast(t.published(ids.length));
		},
		onUnpublish: (ids) => {
			props.onUnpublish(ids);
			toast(t.unpublished(ids.length));
		},
		onTrash: askTrash,
	};

	const filters = filterCount(state);
	const searching = (state.q ?? "").trim() !== "";
	const applied = filters > 0 || searching;
	const current = path.at(-1);
	const isEmpty = !applied && current === undefined && collectionTotal === 0 && folders.length === 0;

	const clearAll = () => onState({ sort: state.sort, order: state.order, folder: state.folder, in: state.in });
	const span = columns.length + 2;
	const sizes = [CHECK, ...columns.map((column) => widths[column.id] ?? column.size), END];
	const from = total === 0 ? 0 : (page - 1) * pageSize + 1;

	const header = (
		<PageHeader
			title={
				current ? (
					<PagePath
						label={t.path}
						steps={[
							{ label: props.collectionLabel, href: props.folderHref(null) },
							...path.slice(0, -1).map((folder) => ({ label: folder.name, href: props.folderHref(folder.id) })),
						]}
						current={current.name}
						fold={path.length > 3 ? path.length - 2 : 0}
					/>
				) : (
					props.collectionLabel
				)
			}
			note={
				isEmpty ? undefined : (
					<Text variant="note" tone="subtle">
						{applied ? t.count(total, collectionTotal) : t.count(total)}
					</Text>
				)
			}
			assistant={<AssistantSlot />}
		>
			{!isEmpty && (
				<SearchArea state={state} onState={onState} folderName={current?.name} defaultOpen={props.defaultSearchOpen} />
			)}
			{props.templates.length > 0 ? (
				<SplitButton
					icon={<Add />}
					onClick={() => props.onNew()}
					menuLabel={t.more}
					menu={
						<MenuSub label={t.fromTemplate}>
							{props.templates.map((template) => (
								<MenuItem key={template.id} onSelect={() => props.onNew(template.id)}>
									{template.name}
								</MenuItem>
							))}
						</MenuSub>
					}
				>
					{t.newEntry}
				</SplitButton>
			) : (
				<Button icon={<Add />} onClick={() => props.onNew()}>
					{t.newEntry}
				</Button>
			)}
		</PageHeader>
	);

	if (isEmpty)
		return (
			<PageColumn width="full">
				{header}
				<Empty title={t.empty}>
					<EmptyStep onSelect={() => props.onNew()}>{t.firstEntry}</EmptyStep>
					{props.templates.length > 0 && (
						<EmptyStep onSelect={() => props.onNew(props.templates[0].id)}>{t.fromTemplate}</EmptyStep>
					)}
				</Empty>
			</PageColumn>
		);

	const showFolders = !applied;
	const last = columns.at(-1)?.id;
	return (
		<PageColumn width="full">
			{header}
			<Table label={t.table} columns={sizes} stickyHeader>
				<TableHeader>
					<SelectAll
						label={t.selectPage}
						disabled={entries.length === 0}
						state={selected.length === 0 ? "none" : selected.length === entries.length ? "all" : "some"}
						onChange={(on) => setPicked(on ? entries.map((entry) => entry.id) : [])}
					/>
					{columns.map((column) => {
						const width = widths[column.id] ?? column.size;
						return (
							<ColumnHead
								key={column.id}
								column={column}
								state={state}
								onState={onState}
								locales={props.locales}
								options={column.kind === "relation" ? (props.relationOptions[column.field] ?? []) : []}
								onHide={column.kind === "title" ? undefined : () => props.onHideColumn(column.id)}
								resize={
									width === undefined || column.id === last
										? undefined
										: {
												value: width,
												onChange: (value, commit) => commit && props.onWidth(column.id, value),
												onReset: () => props.onWidth(column.id, undefined),
											}
								}
							/>
						);
					})}
					<HeadEnd>
						{props.hiddenColumns.length > 0 && (
							<DropdownMenu
								align="end"
								trigger={
									<IconButton label={t.addColumn} size="xs">
										<Add />
									</IconButton>
								}
							>
								{props.hiddenColumns.map((column) => (
									<MenuItem key={column.id} onSelect={() => props.onShowColumn(column.id)}>
										{column.label}
									</MenuItem>
								))}
							</DropdownMenu>
						)}
					</HeadEnd>
				</TableHeader>
				<TableBody>
					{showFolders && current && <FolderRow folder={path.at(-2) ?? null} ctx={ctx} up />}
					{showFolders &&
						folders.map((folder) => (
							<FolderRow key={folder.id} folder={folder} ctx={ctx} onTrashFolder={(f) => setAsking({ folder: f })} />
						))}
					{entries.map((entry) => (
						<EntryRow
							key={entry.id}
							entry={entry}
							ctx={ctx}
							selected={selected.includes(entry.id)}
							onSelect={(on) => pick(entry.id, on)}
						/>
					))}
					{entries.length === 0 && applied && (
						<NoMatchRow
							span={span}
							message={t.noMatch}
							action={
								<TextButton variant="underline" onClick={clearAll}>
									{searching && filters > 0 ? t.clearAll : searching ? t.clearSearch : t.clearFilters}
								</TextButton>
							}
						/>
					)}
				</TableBody>
			</Table>
			<ListFooter
				layout="bar"
				end={
					(filters > 0 || pages > 1) && (
						<>
							{filters > 0 && (
								<Text variant="caption" tone="subtle">
									{t.filters(filters)} ·{" "}
									<TextButton variant="underline" size="caption" onClick={clearAll}>
										{t.clearAll}
									</TextButton>
								</Text>
							)}
							<Pagination
								page={page}
								count={pages}
								onPageChange={(next) => onState({ ...state, page: next === 1 ? undefined : next })}
							/>
						</>
					)
				}
			>
				{total > 0 && (
					<Text variant="caption" tone="subtle" mono>
						{t.range(from, Math.min(total, page * pageSize), total)}
					</Text>
				)}
				<PageSizeMenu
					label={t.perPage(pageSize)}
					value={pageSize}
					options={PAGE_SIZES.map((size) => ({ value: size, label: t.perPage(size) }))}
					onValueChange={props.onPageSize}
				/>
			</ListFooter>
			{selected.length > 0 && (
				<BulkBar
					place="float"
					label={t.selected(selected.length)}
					clearLabel={t.clearSelection}
					onClear={() => setPicked([])}
				>
					<DropdownMenu
						trigger={
							<Button variant="ghost" size="sm" icon={<FolderIcon />}>
								{t.moveTo}
							</Button>
						}
					>
						{props.folderTree.map((folder) => (
							<MenuItem key={folder.id ?? "top"} onSelect={() => ctx.onMove(selected, folder.id)}>
								{`${"· ".repeat(folder.depth)}${folder.id === null ? t.top : folder.name}`}
							</MenuItem>
						))}
					</DropdownMenu>
					{selectedEntries.some((entry) => entry.locales[entry.source_locale] !== "published") && (
						<Button variant="ghost" size="sm" onClick={() => ctx.onPublish(selected)}>
							{t.publish}
						</Button>
					)}
					{selectedEntries.some((entry) => entry.locales[entry.source_locale] !== "draft") && (
						<Button variant="ghost" size="sm" onClick={() => ctx.onUnpublish(selected)}>
							{t.unpublish}
						</Button>
					)}
					<Separator orientation="vertical" length="bar" />
					<Button variant="ghost-danger" size="sm" icon={<TrashCan />} onClick={() => askTrash(selected)}>
						{t.toTrash}
					</Button>
				</BulkBar>
			)}
			<AlertDialog
				open={asking !== null}
				onOpenChange={(open) => !open && setAsking(null)}
				title={asking !== null && "folder" in asking ? t.trashAskFolder(asking.folder.name) : t.trashAsk}
				description={asking !== null && "published" in asking ? t.trashAskWhy(asking.published) : undefined}
				actions={
					<Button
						variant="danger"
						onClick={() => {
							if (asking && "folder" in asking) trashFolderNow(asking.folder);
							else if (asking) trashNow(asking.ids);
							setAsking(null);
						}}
					>
						{t.toTrash}
					</Button>
				}
			/>
		</PageColumn>
	);
}

/** "검색" 버튼과 그 자리에서 열리는 검색 상자. 비우고 벗어나거나 비우고 Esc면 다시 버튼이다. 검색어는 상자 안에만 있다. */
function SearchArea({
	state,
	onState,
	folderName,
	defaultOpen,
}: {
	state: ListSearch;
	onState: (next: ListSearch) => void;
	folderName?: string;
	defaultOpen?: boolean;
}) {
	const t = useMessages().list;
	const [open, setOpen] = useState(defaultOpen ?? false);
	const [typed, setTyped] = useState(false);
	const button = useRef<HTMLSpanElement>(null);
	const q = state.q ?? "";
	const shown = open || q !== "";
	const close = () => {
		setOpen(false);
		setTyped(false);
		requestAnimationFrame(() => button.current?.querySelector("button")?.focus());
	};
	if (!shown)
		return (
			<span ref={button}>
				<Button variant="ghost" icon={<Search />} onClick={() => setOpen(true)}>
					{t.search}
				</Button>
			</span>
		);
	const onBlur = (event: FocusEvent<HTMLSpanElement>) => {
		const next = event.relatedTarget;
		if (q !== "" || (next instanceof Node && event.currentTarget.contains(next))) return;
		if (next instanceof Element && next.closest("[role=menu]")) return;
		setOpen(false);
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Escape" && q === "") {
			event.preventDefault();
			close();
		}
	};
	return (
		<search onBlur={onBlur}>
			<SearchBox
				value={q}
				onValueChange={(value) => {
					setTyped(true);
					onState({ ...state, q: value === "" ? undefined : value, page: undefined });
				}}
				label={t.searchLabel}
				placeholder={t.searchLabel}
				clearLabel={t.searchClear}
				autoFocus={open || typed}
				onKeyDown={onKeyDown}
				pickerLabel={t.picker}
				targets={(["all", "title", "slug", "body"] as const).map((value) => ({ value, label: t.targets[value] }))}
				target={state.in ?? "all"}
				onTargetChange={(next) =>
					onState({ ...state, in: next === "all" ? undefined : (next as ListSearch["in"]), page: undefined })
				}
				scopes={
					folderName === undefined
						? undefined
						: [
								{ value: "folder", label: folderName },
								{ value: "all", label: t.scopeAll },
							]
				}
				scope={state.scope ?? "folder"}
				onScopeChange={(next) => onState({ ...state, scope: next === "all" ? "all" : undefined, page: undefined })}
			/>
		</search>
	);
}
