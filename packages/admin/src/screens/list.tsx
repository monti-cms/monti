import {
	BulkActionBar,
	Button,
	Checkbox,
	ConfirmDialog,
	Dialog,
	EmptyState,
	Icon,
	LocaleBadge,
	Menu,
	MenuItem,
	MenuSeparator,
	Popover,
	SearchInput,
	SplitButton,
	StatusDot,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Textarea,
} from "@monti-cms/ui";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import {
	ArrowDown,
	ArrowUp,
	Check,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Copy,
	CornerLeftUp,
	Ellipsis,
	Folder,
	FolderPlus,
	Plus,
	RotateCcw,
	Sparkles,
	Trash2,
	Upload,
	X,
} from "lucide-react";
import { type DragEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import type { Entry, Field, PublicationState } from "../data/types.ts";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import {
	NEW_ENTRY,
	relationNames,
	statusOf,
	titleFieldKey,
	titleOf,
	validateEntryForPublish,
} from "../entities/entry/model/entry.ts";
import { folderPath } from "../entities/folder/model/tree.ts";
import { filterEntries, pageOf } from "../fixtures/query.ts";
import type { Fixtures } from "../fixtures/scenarios.ts";
import { useFixtures, useUpdateFixtures } from "../shared/api/provider.tsx";
import { localeName } from "../shared/i18n/format.ts";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import { useToast } from "../shared/ui/toast.ts";
import { MoveFolderMenu, NewFolderDialog } from "./folder-dialog.tsx";
import { AdminFrame, PageHeader, PageToast } from "./frame.tsx";

// 컬렉션 목록(글 · 태그 · 사람): 머리 줄(제목 · 수 · 찾기 · 새 글), 폴더 줄이 먼저 서는 표, 바닥의 쪽 넘기기,
// 고른 줄이 있으면 아래 가운데에 떠 있는 일괄 막대. 언어가 여럿인 사이트는 `상태` 열 대신 `언어` 열이 언어마다 상태를 보인다.

/** 처음 상태에서는 숨겨 두는 열(주소는 `+` 열 메뉴에서 켤 수 있고, 숨겨 둔 동안에는 제목 옆에 가리킬 때만 보인다). */
const DEFAULT_HIDDEN = ["slug"] as const;

/** 체크박스 · 더보기 고정 칸의 너비 합(44px × 2). */
const COMPACT_WIDTHS = 88;

interface ColumnDef {
	key: string;
	label: string;
	/** 숨길 수 없는 열(제목). */
	locked?: boolean;
	grow?: boolean;
	/** 표 전체 폭 100% 안에서 이 열이 차지하는 기본 비중. */
	defaultWeight: number;
	minWidth: number;
	field?: Field;
}

/** 열 차례 배열에서 `fromKey`를 `toKey` 앞/뒤로 옮긴다. */
function reorderKeys(keys: readonly string[], fromKey: string, toKey: string, side: "start" | "end"): string[] {
	const rest = keys.filter((key) => key !== fromKey);
	const targetIndex = rest.indexOf(toKey);
	if (targetIndex === -1) return [...keys];
	const insertAt = side === "start" ? targetIndex : targetIndex + 1;
	return [...rest.slice(0, insertAt), fromKey, ...rest.slice(insertAt)];
}

/** 한 칸 앞/뒤로 옮긴다. */
function shiftKey(keys: readonly string[], key: string, delta: -1 | 1): string[] {
	const index = keys.indexOf(key);
	const next = index + delta;
	if (index === -1 || next < 0 || next >= keys.length) return [...keys];
	const copy = [...keys];
	const [item] = copy.splice(index, 1);
	if (item !== undefined) copy.splice(next, 0, item);
	return copy;
}

/** 제목 칸 말고 표에 서는 칸(텍스트 칸은 목록에 넣지 않는다). */
const isColumn = (key: string, field: Field) =>
	!["title", "name"].includes(key) && (field.type === "relation" || field.type === "select");

/** 가리키거나 고른 줄에서만 보이는 것(더보기). */
const ON_ROW = "invisible in-data-[state=selected]:visible in-[[data-slot=table-row]:hover]:visible";
/** 숨겨 둔 주소: 가리키거나 고른 줄에서만 공간을 차지해 제목 폭을 먹지 않는다. */
const ON_SLUG = "hidden in-data-[state=selected]:inline in-[[data-slot=table-row]:hover]:inline";

/** 칸 하나의 보이는 값. */
function cellText(fixtures: Fixtures, field: Field, value: unknown): string {
	if (field.type === "relation") return relationNames(fixtures, value).join(", ");
	return value === null || value === undefined ? "" : String(value);
}

/** 줄 안의 체크박스 · 더보기 칸: 눌러도 줄이 열리지 않게 한다. */
const keepRow = (event: MouseEvent) => event.stopPropagation();

export function ListScreen() {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const ai = useAiDock();
	const navigate = useNavigate();
	const { collection } = useParams({ from: "/frame/c/$collection" });
	const search = useSearch({ from: "/frame/c/$collection" });
	const [listView, setListView] = usePref("listView");
	const [allColumns, setAllColumns] = usePref("listColumns");
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
	const [dragKey, setDragKey] = useState<string | null>(null);
	const [dropTarget, setDropTarget] = useState<{ key: string; side: "start" | "end" } | null>(null);
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [sort, setSort] = useState<{ key: "updated" | "title"; dir: "asc" | "desc" }>({
		key: "updated",
		dir: "desc",
	});
	const [creatingFolder, setCreatingFolder] = useState(false);
	const [importing, setImporting] = useState(false);
	const [importText, setImportText] = useState("");
	const [pendingTrash, setPendingTrash] = useState<ReadonlySet<string> | null>(null);
	const resizeRef = useRef<{
		leftKey: string;
		rightKey: string;
		leftWeight: number;
		rightWeight: number;
		baseWidths: Record<string, number>;
	} | null>(null);
	const [toast, notify] = useToast();

	const schema = fixtures.schema.collections[collection];
	const label = schema?.label ?? collection;
	const multilingual = fixtures.schema.locales.length > 1;
	const folderId = search.folder;
	const scopeKey = `${collection}\0${folderId ?? ""}\0${search.q ?? ""}\0${JSON.stringify(filters)}`;
	useEffect(() => {
		void scopeKey;
		setPicked(new Set());
	}, [scopeKey]);
	const path = folderPath(fixtures.folders, folderId);
	const parentFolderId = path.length >= 2 ? path[path.length - 2]?.id : undefined;
	const folders = fixtures.folders.filter(
		(folder) => folder.scope === collection && folder.parent_id === (folderId ?? null),
	);
	const fieldColumns = Object.entries(schema?.fields ?? {}).filter(([key, field]) => isColumn(key, field));
	const baseMatches = filterEntries(fixtures.entries, {
		collection,
		folder: folderId ?? null,
		q: search.q,
		status: filters.status as PublicationState | undefined,
		locale: filters.locales,
	});
	const filteredMatches = baseMatches.filter((entry) => {
		for (const [key, field] of fieldColumns) {
			const wanted = filters[key];
			if (!wanted) continue;
			const raw = entry.fields[key];
			if (field.type === "relation") {
				const ids = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
				if (!ids.includes(wanted)) return false;
			} else if (String(raw ?? "") !== wanted) {
				return false;
			}
		}
		return true;
	});
	const matches = [...filteredMatches].sort((a, b) => {
		const diff =
			sort.key === "title"
				? titleOf(a).localeCompare(titleOf(b), "ko")
				: a.updated_at.getTime() - b.updated_at.getTime();
		return sort.dir === "asc" ? diff : -diff;
	});
	const activeFilterCount = Object.values(filters).filter(Boolean).length;
	const totalPages = Math.max(1, Math.ceil(matches.length / listView.pageSize));
	const safePage = Math.min(Math.max(1, search.page ?? 1), totalPages);
	const { items, total, pages } = pageOf(matches, safePage, listView.pageSize);
	const page = safePage;
	const from = total === 0 ? 0 : (page - 1) * listView.pageSize + 1;

	const filterOptionsFor = (column: ColumnDef): { value: string; label: string }[] => {
		if (column.key === "status") {
			return [
				{ value: "published", label: m.list.statusLabels.published },
				{ value: "changed", label: m.list.statusLabels.changed },
				{ value: "draft", label: m.list.statusLabels.draft },
			];
		}
		if (column.key === "locales") {
			return fixtures.schema.locales.map((code) => ({ value: code, label: localeName(code, code) }));
		}
		const field = column.field;
		if (field?.type === "relation") {
			const targetCollection = field.to;
			return fixtures.entries
				.filter((entry) => entry.collection === targetCollection)
				.map((entry) => ({ value: entry.id, label: titleOf(entry) || entry.id }));
		}
		if (field?.type === "select") {
			return field.options.map((option) => ({ value: option, label: option }));
		}
		return [];
	};

	const setFilter = (key: string, value: string | undefined) => {
		setFilters((prev) => {
			if (value === undefined) {
				const { [key]: _removed, ...rest } = prev;
				return rest;
			}
			return { ...prev, [key]: value };
		});
		go({ page: undefined });
	};

	const toggleSort = (key: "updated" | "title") =>
		setSort((prev) =>
			prev.key === key
				? { key, dir: prev.dir === "desc" ? "asc" : "desc" }
				: { key, dir: key === "updated" ? "desc" : "asc" },
		);
	const baseColumns: ColumnDef[] = [
		...(multilingual ? [] : [{ key: "status", label: m.list.columns.status, defaultWeight: 110, minWidth: 76 }]),
		{ key: "title", label: m.list.columns.title, locked: true, grow: true, defaultWeight: 420, minWidth: 160 },
		{ key: "slug", label: m.list.columns.slug, defaultWeight: 150, minWidth: 88 },
		...fieldColumns.map(([key, field]) => ({
			key,
			label: field.label ?? key,
			defaultWeight: 140,
			minWidth: 80,
			field,
		})),
		...(multilingual ? [{ key: "locales", label: m.list.columns.locales, defaultWeight: 170, minWidth: 96 }] : []),
		{ key: "updated", label: m.list.columns.updated, defaultWeight: 100, minWidth: 80 },
	];

	const saved = allColumns[collection];
	const byKey = new Map(baseColumns.map((column) => [column.key, column]));
	const orderedColumns: ColumnDef[] = [];
	const seen = new Set<string>();
	for (const key of saved?.order ?? []) {
		const found = byKey.get(key);
		if (found && !seen.has(key)) {
			orderedColumns.push(found);
			seen.add(key);
		}
	}
	for (const column of baseColumns) {
		if (!seen.has(column.key)) orderedColumns.push(column);
	}

	const hiddenKeys = new Set(saved ? saved.hidden : DEFAULT_HIDDEN);
	const widths = saved?.widths ?? {};
	const shown = (column: ColumnDef) => column.locked === true || !hiddenKeys.has(column.key);
	const visibleColumns = orderedColumns.filter(shown);
	const slugColumnVisible = visibleColumns.some((column) => column.key === "slug");
	const span = visibleColumns.length + 2;
	const weightOf = (column: ColumnDef) => widths[column.key] ?? column.defaultWeight;
	const totalWeight = visibleColumns.reduce((sum, column) => sum + weightOf(column), 0);

	const saveColumns = (next: { order?: string[]; hidden?: string[]; widths?: Record<string, number> }) =>
		setAllColumns({
			...allColumns,
			[collection]: {
				order: next.order ?? orderedColumns.map((column) => column.key),
				hidden: next.hidden ?? [...hiddenKeys],
				widths: next.widths ?? widths,
			},
		});

	const resetColumns = () => {
		const { [collection]: _removed, ...rest } = allColumns;
		setAllColumns(rest);
	};

	const startPairResize = (left: ColumnDef, right: ColumnDef) => {
		resizeRef.current = {
			leftKey: left.key,
			rightKey: right.key,
			leftWeight: weightOf(left),
			rightWeight: weightOf(right),
			baseWidths: widths,
		};
	};

	/** 전체 표 폭은 100% 그대로 두고 맞닿은 두 열 사이에서만 비율을 나눈다. */
	const resizePair = (
		left: ColumnDef,
		right: ColumnDef,
		deltaPx: number,
		startWidth: number,
		nextStartWidth: number,
	) => {
		const snap = resizeRef.current;
		if (!snap || snap.leftKey !== left.key || snap.rightKey !== right.key) return;
		const pairPx = startWidth + nextStartWidth;
		if (pairPx <= 0) return;
		const minLeft = Math.min(left.minWidth, pairPx * 0.45);
		const minRight = Math.min(right.minWidth, pairPx * 0.45);
		const clampedDx = Math.max(-(startWidth - minLeft), Math.min(nextStartWidth - minRight, deltaPx));
		const pairWeight = snap.leftWeight + snap.rightWeight;
		const nextLeft = Math.max(
			10,
			Math.min(pairWeight - 10, Math.round((pairWeight * (startWidth + clampedDx)) / pairPx)),
		);
		const nextRight = Math.max(10, pairWeight - nextLeft);
		saveColumns({
			widths: {
				...snap.baseWidths,
				[left.key]: nextLeft,
				[right.key]: nextRight,
			},
		});
	};

	const resetPairWidth = (leftKey: string, rightKey: string) => {
		if (!(leftKey in widths) && !(rightKey in widths)) return;
		const { [leftKey]: _a, [rightKey]: _b, ...rest } = widths;
		saveColumns({ widths: rest });
	};

	const toggleColumn = (key: string, on: boolean) => {
		const next = new Set(hiddenKeys);
		if (on) next.delete(key);
		else next.add(key);
		saveColumns({ hidden: [...next] });
	};

	const onHeadDragStart = (key: string) => (event: DragEvent<HTMLTableCellElement>) => {
		event.dataTransfer.effectAllowed = "move";
		event.dataTransfer.setData("text/plain", key);
		setDragKey(key);
	};

	const onHeadDragOver = (key: string) => (event: DragEvent<HTMLTableCellElement>) => {
		if (!dragKey || dragKey === key) return;
		event.preventDefault();
		event.dataTransfer.dropEffect = "move";
		const rect = event.currentTarget.getBoundingClientRect();
		const side: "start" | "end" = event.clientX < rect.left + rect.width / 2 ? "start" : "end";
		setDropTarget((prev) => (prev?.key === key && prev.side === side ? prev : { key, side }));
	};

	const onHeadDrop = (key: string) => (event: DragEvent<HTMLTableCellElement>) => {
		event.preventDefault();
		if (dragKey && dragKey !== key) {
			const side = dropTarget?.key === key ? dropTarget.side : "start";
			const nextOrder = reorderKeys(
				orderedColumns.map((column) => column.key),
				dragKey,
				key,
				side,
			);
			saveColumns({ order: nextOrder });
		}
		setDragKey(null);
		setDropTarget(null);
	};

	const onHeadDragEnd = () => {
		setDragKey(null);
		setDropTarget(null);
	};

	const go = (next: { folder?: string; q?: string; page?: number }) =>
		navigate({ to: "/c/$collection", params: { collection }, search: { ...search, ...next } });
	const open = (entry: Entry) => navigate({ to: "/c/$collection/$id", params: { collection, id: entry.id } });
	const create = (template?: string) =>
		navigate({
			to: "/c/$collection/$id",
			params: { collection, id: NEW_ENTRY },
			search: {
				...(template === undefined ? {} : { template }),
				...(folderId === undefined ? {} : { folder: folderId }),
			},
		});
	const pick = (id: string, on: boolean) =>
		setPicked((prev) => {
			const next = new Set(prev);
			if (on) next.add(id);
			else next.delete(id);
			return next;
		});
	const allPicked = items.length > 0 && items.every((entry) => picked.has(entry.id));

	/** 고른 글들을 한꺼번에 바꾼다. */
	const changePicked = (change: (entry: Entry) => Entry, message: string) => {
		update((prev) => ({
			...prev,
			entries: prev.entries.map((entry) => (picked.has(entry.id) ? change(entry) : entry)),
		}));
		setPicked(new Set());
		notify(message);
	};
	const withStatus = (status: PublicationState) => (entry: Entry) => ({
		...entry,
		locales: { ...entry.locales, [entry.source_locale]: status },
	});
	const publishPicked = () => {
		const targets = fixtures.entries.filter((entry) => picked.has(entry.id));
		if (targets.length === 0) return;
		for (const entry of targets) {
			const invalid = validateEntryForPublish(fixtures, entry);
			if (invalid === "title") {
				notify(m.editor.validationTitleRequired);
				return;
			}
			if (invalid === "slug") {
				notify(m.editor.validationSlugDuplicate);
				return;
			}
		}
		const now = new Date();
		update((prev) => {
			const nextSnapshots = { ...prev.publishedSnapshots };
			const nextEntries = prev.entries.map((entry) => {
				if (!picked.has(entry.id)) return entry;
				nextSnapshots[entry.id] = {
					slug: entry.slug,
					fields: structuredClone(entry.fields),
					body: entry.body ? structuredClone(entry.body) : null,
					published_at: now,
				};
				return {
					...entry,
					published_at: now,
					updated_at: now,
					locales: { ...entry.locales, [entry.source_locale]: "published" as const },
				};
			});
			return { ...prev, entries: nextEntries, publishedSnapshots: nextSnapshots };
		});
		setPicked(new Set());
		notify(m.list.published);
	};
	const executeTrash = (ids: ReadonlySet<string>) => {
		const targets = fixtures.entries.filter((entry) => ids.has(entry.id));
		if (targets.length === 0) return;
		update((prev) => ({
			...prev,
			entries: prev.entries.filter((entry) => !ids.has(entry.id)),
			trashedEntries: [...targets, ...prev.trashedEntries],
			trash: [
				...targets.map((entry) => ({
					kind: "entry" as const,
					id: entry.id,
					name: titleOf(entry) || null,
					trashed_at: new Date(),
				})),
				...prev.trash,
			],
		}));
		setPicked(new Set());
		notify(m.list.trashed(targets.length), {
			label: m.list.undo,
			onClick: () => {
				const targetIds = new Set(targets.map((entry) => entry.id));
				update((prev) => {
					const existing = new Set(prev.entries.map((entry) => entry.id));
					const restoreTargets = targets.filter((entry) => !existing.has(entry.id));
					return {
						...prev,
						entries: [...restoreTargets, ...prev.entries],
						trashedEntries: prev.trashedEntries.filter((entry) => !targetIds.has(entry.id)),
						trash: prev.trash.filter((item) => !(item.kind === "entry" && targetIds.has(item.id))),
					};
				});
			},
		});
	};
	const requestTrash = (ids: ReadonlySet<string>) => {
		const hasPublished = fixtures.entries.some(
			(entry) => ids.has(entry.id) && Object.values(entry.locales).some((status) => status !== "draft"),
		);
		if (hasPublished) {
			setPendingTrash(ids);
			return;
		}
		executeTrash(ids);
	};
	const duplicateEntry = (entry: Entry) => {
		const titleKey = titleFieldKey(fixtures, collection);
		const currentTitle = titleOf(entry);
		const now = new Date();
		const copy: Entry = {
			...entry,
			id: `${collection}-${crypto.randomUUID().slice(0, 8)}`,
			slug: entry.slug ? `${entry.slug}-copy` : null,
			fields: { ...entry.fields, [titleKey]: currentTitle ? `${currentTitle} (복사본)` : "" },
			locales: Object.fromEntries(Object.keys(entry.locales).map((code) => [code, "draft" as const])),
			created_at: now,
			updated_at: now,
			published_at: null,
		};
		update((prev) => ({ ...prev, entries: [copy, ...prev.entries] }));
		notify(m.list.duplicated);
	};
	const runImport = () => {
		const raw = importText.trim();
		if (raw === "") return;
		const titleKey = titleFieldKey(fixtures, collection);
		const sourceLocale = fixtures.schema.locales[0] ?? "ko";
		let rows: Array<{ title: string; slug?: string }> = [];
		try {
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) {
				rows = parsed
					.map((item) => {
						if (typeof item === "string") return { title: item.trim() };
						if (item && typeof item === "object") {
							const record = item as Record<string, unknown>;
							const text = String(record.title ?? record.name ?? "").trim();
							const slug = typeof record.slug === "string" ? record.slug.trim() : undefined;
							return { title: text, slug };
						}
						return { title: "" };
					})
					.filter((item) => item.title !== "");
			}
		} catch {
			rows = raw
				.split(/\r?\n/)
				.map((line) => ({ title: line.trim() }))
				.filter((item) => item.title !== "");
		}
		if (rows.length === 0) return;
		const now = new Date();
		const created: Entry[] = rows.map((row, index) => ({
			id: `${collection}-imp-${crypto.randomUUID().slice(0, 8)}-${index}`,
			collection,
			slug: row.slug ?? null,
			folder_id: folderId ?? null,
			fields: { [titleKey]: row.title },
			locale: sourceLocale,
			source_locale: sourceLocale,
			locales: { [sourceLocale]: "draft" },
			created_at: now,
			updated_at: now,
			published_at: null,
		}));
		update((prev) => ({ ...prev, entries: [...created, ...prev.entries] }));
		setImportText("");
		setImporting(false);
		notify(m.list.imported(created.length));
	};

	const templates = fixtures.templates.filter((template) => template.collection === collection);
	const title =
		path.length === 0 ? (
			label
		) : (
			<span className="flex items-baseline gap-2">
				<button
					type="button"
					onClick={() => go({ folder: undefined, page: undefined })}
					className="cursor-pointer border-0 bg-transparent p-0 font-sans text-muted text-type-title hover:text-ink"
				>
					{label}
				</button>
				{path.map((folder, index) => (
					<span key={folder.id} className="flex items-baseline gap-2">
						<span className="text-muted">/</span>
						{index < path.length - 1 ? (
							<button
								type="button"
								onClick={() => go({ folder: folder.id, page: undefined })}
								className="cursor-pointer border-0 bg-transparent p-0 font-sans text-muted text-type-title hover:text-ink"
							>
								{folder.name}
							</button>
						) : (
							<span>{folder.name}</span>
						)}
					</span>
				))}
			</span>
		);

	return (
		<AdminFrame>
			<PageHeader title={title} count={m.list.count(matches.length)}>
				<div className="w-60">
					<SearchInput
						size="lg"
						value={search.q ?? ""}
						onValueChange={(q) => go({ q: q === "" ? undefined : q, page: undefined })}
						placeholder={m.list.search}
					/>
				</div>
				<SplitButton
					onClick={() => create()}
					menuLabel={m.list.createMenu}
					menu={
						<>
							<MenuItem onClick={() => setCreatingFolder(true)}>
								<Icon icon={FolderPlus} />
								{m.list.newFolder}
							</MenuItem>
							<MenuItem onClick={() => setImporting(true)}>
								<Icon icon={Upload} />
								{m.list.importEntries}
							</MenuItem>
							<MenuSeparator />
							{templates.length === 0 ? (
								<MenuItem disabled>{m.list.noTemplates}</MenuItem>
							) : (
								templates.map((template) => (
									<MenuItem key={template.id} onClick={() => create(template.id)}>
										{m.list.fromTemplate(template.name)}
									</MenuItem>
								))
							)}
						</>
					}
				>
					<Icon icon={Plus} />
					{m.list.create}
				</SplitButton>
			</PageHeader>

			<div className={`flex flex-1 flex-col pt-6 ${picked.size > 0 ? "pb-20" : "pb-6"}`}>
				{matches.length === 0 && (folders.length === 0 || activeFilterCount > 0 || Boolean(search.q)) ? (
					<div className="flex flex-1 items-start justify-center pt-24">
						{search.q || activeFilterCount > 0 ? (
							<EmptyState
								title={m.list.noMatch.title}
								description={m.list.noMatch.description}
								action={
									<Button
										variant="secondary"
										onClick={() => {
											setFilters({});
											go({ q: undefined, page: undefined });
										}}
									>
										{m.list.noMatch.clear}
									</Button>
								}
							/>
						) : (
							<EmptyState
								title={m.list.empty.title}
								description={m.list.empty.description}
								action={
									<Button onClick={() => create()}>
										<Icon icon={Plus} />
										{m.list.create}
									</Button>
								}
							/>
						)}
					</div>
				) : (
					<Table layout="fixed" fixedColumnsWidth={COMPACT_WIDTHS}>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										aria-label={m.list.selectAll}
										checked={allPicked}
										indeterminate={picked.size > 0 && !allPicked}
										onCheckedChange={(on) => setPicked(new Set(on ? items.map((entry) => entry.id) : []))}
									/>
								</TableHead>
								{visibleColumns.map((column, index) => {
									const nextColumn = visibleColumns[index + 1];
									const widthPercent = totalWeight > 0 ? (weightOf(column) / totalWeight) * 100 : undefined;
									const options = filterOptionsFor(column);
									const activeValue = filters[column.key];
									const activeLabel = options.find((opt) => opt.value === activeValue)?.label;
									const sortable = column.key === "updated" || column.key === "title";
									const sortedHere = sortable && sort.key === column.key;
									return (
										<TableHead
											key={column.key}
											grow={column.grow}
											widthPercent={widthPercent}
											onResizeStart={nextColumn ? () => startPairResize(column, nextColumn) : undefined}
											onResize={
												nextColumn
													? (deltaPx, startWidth, nextStartWidth) =>
															resizePair(column, nextColumn, deltaPx, startWidth, nextStartWidth)
													: undefined
											}
											onResetWidth={nextColumn ? () => resetPairWidth(column.key, nextColumn.key) : undefined}
											resizeLabel={m.list.resizeColumn(column.label)}
											reorderable
											dragging={dragKey === column.key}
											dropSide={dropTarget?.key === column.key ? dropTarget.side : undefined}
											onDragStart={onHeadDragStart(column.key)}
											onDragOver={onHeadDragOver(column.key)}
											onDrop={onHeadDrop(column.key)}
											onDragEnd={onHeadDragEnd}
										>
											{sortable ? (
												<button
													type="button"
													onClick={() => toggleSort(column.key as "updated" | "title")}
													className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-medium font-sans text-label text-type-label hover:text-ink"
												>
													{sortedHere ? <Icon icon={sort.dir === "asc" ? ArrowUp : ArrowDown} size="sm" /> : null}
													{column.label}
												</button>
											) : options.length > 0 ? (
												<span className="inline-flex max-w-full items-center gap-1">
													<Menu
														trigger={
															<button
																type="button"
																data-filtered={activeValue !== undefined || undefined}
																className="inline-flex max-w-full cursor-pointer items-center gap-1 truncate rounded-sm border-0 bg-transparent px-1 py-0.5 font-medium font-sans text-label text-type-label hover:bg-hover hover:text-ink data-filtered:bg-selected data-filtered:text-ink"
															>
																<span className="truncate">{activeLabel ?? column.label}</span>
																<Icon icon={ChevronDown} size="sm" />
															</button>
														}
													>
														<MenuItem onClick={() => setFilter(column.key, undefined)}>
															{activeValue === undefined ? (
																<Icon icon={Check} size="sm" />
															) : (
																<span className="size-3.5" />
															)}
															{m.list.filterAll}
														</MenuItem>
														<MenuSeparator />
														{options.map((option) => (
															<MenuItem key={option.value} onClick={() => setFilter(column.key, option.value)}>
																{activeValue === option.value ? (
																	<Icon icon={Check} size="sm" />
																) : (
																	<span className="size-3.5" />
																)}
																{option.label}
															</MenuItem>
														))}
													</Menu>
													{activeValue !== undefined ? (
														<button
															type="button"
															aria-label={m.list.filterClear}
															onClick={() => setFilter(column.key, undefined)}
															className="inline-flex size-4 cursor-pointer items-center justify-center rounded-xs border-0 bg-transparent p-0 text-muted hover:bg-hover hover:text-ink"
														>
															<Icon icon={X} size="sm" />
														</button>
													) : null}
												</span>
											) : (
												column.label
											)}
										</TableHead>
									);
								})}
								<TableHead compact>
									<Popover
										align="end"
										title={m.list.columnsTitle}
										trigger={
											<Button variant="quiet" size="sm" iconOnly aria-label={m.list.columnsTitle}>
												<Icon icon={Plus} />
											</Button>
										}
									>
										<div className="flex min-w-44 flex-col gap-1.5">
											{orderedColumns.map((column, index) => (
												<div key={column.key} className="flex items-center justify-between gap-2">
													<Checkbox
														label={column.label}
														checked={shown(column)}
														disabled={column.locked}
														onCheckedChange={(on) => toggleColumn(column.key, on)}
													/>
													<span className="flex items-center gap-0.5">
														<Button
															variant="quiet"
															size="sm"
															iconOnly
															aria-label={m.list.moveColumnUp(column.label)}
															disabled={index === 0}
															onClick={() =>
																saveColumns({
																	order: shiftKey(
																		orderedColumns.map((item) => item.key),
																		column.key,
																		-1,
																	),
																})
															}
														>
															<Icon icon={ArrowUp} size="sm" />
														</Button>
														<Button
															variant="quiet"
															size="sm"
															iconOnly
															aria-label={m.list.moveColumnDown(column.label)}
															disabled={index === orderedColumns.length - 1}
															onClick={() =>
																saveColumns({
																	order: shiftKey(
																		orderedColumns.map((item) => item.key),
																		column.key,
																		1,
																	),
																})
															}
														>
															<Icon icon={ArrowDown} size="sm" />
														</Button>
													</span>
												</div>
											))}
											{saved ? (
												<div className="mt-1 border-divider border-t pt-1.5">
													<Button variant="quiet" size="sm" onClick={resetColumns}>
														<Icon icon={RotateCcw} size="sm" />
														{m.list.resetColumns}
													</Button>
												</div>
											) : null}
										</div>
									</Popover>
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{folderId !== undefined ? (
								<TableRow onClick={() => go({ folder: parentFolderId, page: undefined })}>
									<TableCell compact />
									<TableCell colSpan={span - 1}>
										<button
											type="button"
											className="inline-flex cursor-pointer items-center gap-2 font-medium text-muted outline-none hover:text-ink focus-visible:underline"
										>
											<Icon icon={CornerLeftUp} />
											{m.list.parentFolder}
										</button>
									</TableCell>
								</TableRow>
							) : null}
							{folders.map((folder) => (
								<TableRow key={folder.id} onClick={() => go({ folder: folder.id, page: undefined })}>
									<TableCell compact />
									<TableCell colSpan={span - 1}>
										<button
											type="button"
											className="inline-flex cursor-pointer items-center gap-2 font-semibold text-ink outline-none focus-visible:underline"
										>
											<Icon icon={Folder} />
											{folder.name}
										</button>
									</TableCell>
								</TableRow>
							))}
							{items.map((entry) => {
								const on = picked.has(entry.id);
								const entryTitle = titleOf(entry);
								return (
									<TableRow key={entry.id} selected={on} onClick={() => open(entry)}>
										<TableCell compact>
											{/* biome-ignore lint/a11y/noStaticElementInteractions: 줄을 여는 클릭만 막는다. */}
											{/* biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 체크박스가 받는다. */}
											<span className="inline-flex" onClick={keepRow}>
												<Checkbox
													aria-label={m.list.select(entryTitle || m.list.untitled)}
													checked={on}
													onCheckedChange={(next) => pick(entry.id, next)}
												/>
											</span>
										</TableCell>
										{visibleColumns.map((column) => {
											if (column.key === "status") {
												return (
													<TableCell key={column.key}>
														<StatusDot status={statusOf(entry)} />
													</TableCell>
												);
											}
											if (column.key === "title") {
												return (
													<TableCell key={column.key} grow>
														<span className="flex min-w-0 items-center gap-2.5">
															<button
																type="button"
																className="min-w-0 cursor-pointer truncate font-semibold text-ink outline-none focus-visible:underline data-[untitled]:text-muted"
																data-untitled={entryTitle === "" || undefined}
															>
																{entryTitle || m.list.untitled}
															</button>
															{slugColumnVisible ? null : (
																<span className={`flex-none text-label text-type-caption ${ON_SLUG}`}>
																	{entry.slug ?? m.list.noSlug}
																</span>
															)}
														</span>
													</TableCell>
												);
											}
											if (column.key === "slug") {
												return (
													<TableCell key={column.key}>
														<span className="font-mono text-label text-type-caption">
															{entry.slug ?? m.list.noSlug}
														</span>
													</TableCell>
												);
											}
											if (column.key === "locales") {
												return (
													<TableCell key={column.key}>
														<LocaleBadge
															locales={Object.entries(entry.locales).map(([code, status]) => ({ code, status }))}
														/>
													</TableCell>
												);
											}
											if (column.key === "updated") {
												return (
													<TableCell key={column.key}>
														<span className="text-label tabular-nums">{m.format.date(entry.updated_at)}</span>
													</TableCell>
												);
											}
											return (
												<TableCell key={column.key}>
													{column.field ? cellText(fixtures, column.field, entry.fields[column.key]) : ""}
												</TableCell>
											);
										})}
										<TableCell compact>
											{/* biome-ignore lint/a11y/noStaticElementInteractions: 줄을 여는 클릭만 막는다. */}
											{/* biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 더보기 버튼이 받는다. */}
											<span className={`inline-flex ${on ? "" : ON_ROW}`} onClick={keepRow}>
												<Menu
													align="end"
													trigger={
														<Button variant="quiet" size="sm" iconOnly aria-label={m.list.more}>
															<Icon icon={Ellipsis} />
														</Button>
													}
												>
													<MenuItem onClick={() => open(entry)}>{m.list.open}</MenuItem>
													<MenuItem onClick={() => duplicateEntry(entry)}>
														<Icon icon={Copy} />
														{m.list.duplicate}
													</MenuItem>
													<MenuSeparator />
													<MenuItem danger onClick={() => requestTrash(new Set([entry.id]))}>
														<Icon icon={Trash2} />
														{m.list.toTrash}
													</MenuItem>
												</Menu>
											</span>
										</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				)}

				{total > 0 ? (
					<footer className="flex items-center gap-3 pt-3 text-label text-type-label">
						<span className="tabular-nums">{m.list.range(from, from + items.length - 1, total)}</span>
						<Menu
							trigger={
								<Button variant="quiet" size="sm">
									{m.list.perPage(listView.pageSize)}
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							{([25, 50, 100] as const).map((size) => (
								<MenuItem
									key={size}
									onClick={() => {
										setListView({ ...listView, pageSize: size });
										go({ page: undefined });
									}}
								>
									{m.list.perPage(size)}
								</MenuItem>
							))}
						</Menu>
						<div className="ms-auto flex items-center gap-2">
							{activeFilterCount > 0 ? (
								<span className="flex items-center gap-1.5 text-muted text-type-caption">
									<span>{m.list.filtersCount(activeFilterCount)}</span>
									<Button variant="quiet" size="sm" onClick={() => setFilters({})}>
										{m.list.filterClear}
									</Button>
								</span>
							) : null}
							<div className="flex items-center gap-1">
								<Button
									variant="quiet"
									size="sm"
									iconOnly
									aria-label={m.list.previous}
									disabled={page <= 1}
									onClick={() => go({ page: page - 1 })}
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
									aria-label={m.list.next}
									disabled={page >= pages}
									onClick={() => go({ page: page + 1 })}
								>
									<Icon icon={ChevronRight} />
								</Button>
							</div>
						</div>
					</footer>
				) : null}
			</div>

			<div className="pointer-events-none sticky bottom-4 z-20 flex justify-center *:pointer-events-auto">
				<BulkActionBar count={picked.size} onClear={() => setPicked(new Set())} clearLabel={m.list.bulk.clear}>
					<Button
						variant="quiet"
						onClick={() =>
							ai.openWithContext({ label: `${label} ${picked.size}건`, count: picked.size, ids: [...picked] })
						}
					>
						<Icon icon={Sparkles} />
						{m.list.askAi}
					</Button>
					<MoveFolderMenu
						folders={fixtures.folders.filter((folder) => folder.scope === collection)}
						rootLabel={m.list.noFolder}
						onMove={(target) => changePicked((entry) => ({ ...entry, folder_id: target }), m.list.moved)}
					/>
					<Button variant="quiet" onClick={publishPicked}>
						{m.list.bulk.publish}
					</Button>
					<Button variant="quiet" onClick={() => changePicked(withStatus("draft"), m.list.unpublished)}>
						{m.list.bulk.unpublish}
					</Button>
					<Button variant="danger" onClick={() => requestTrash(picked)}>
						<Icon icon={Trash2} />
						{m.list.bulk.toTrash}
					</Button>
				</BulkActionBar>
			</div>
			<NewFolderDialog
				open={creatingFolder}
				onOpenChange={setCreatingFolder}
				scope={collection}
				parentId={folderId ?? null}
				onCreated={() => notify(m.list.folderCreated)}
			/>
			<Dialog
				open={importing}
				onOpenChange={(next) => {
					setImporting(next);
					if (!next) setImportText("");
				}}
				title={m.list.importTitle}
				actions={
					<>
						<Button variant="quiet" onClick={() => setImporting(false)}>
							{m.cancel}
						</Button>
						<Button variant="primary" disabled={importText.trim() === ""} onClick={runImport}>
							{m.list.importSubmit}
						</Button>
					</>
				}
			>
				<Textarea
					rows={6}
					value={importText}
					placeholder={m.list.importPlaceholder}
					onChange={(event) => setImportText(event.target.value)}
				/>
			</Dialog>
			<ConfirmDialog
				open={pendingTrash !== null}
				onOpenChange={(next) => {
					if (!next) setPendingTrash(null);
				}}
				title={m.list.trashPublishedTitle}
				description={m.list.trashPublishedNote}
				confirmLabel={m.list.toTrash}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					if (pendingTrash) executeTrash(pendingTrash);
					setPendingTrash(null);
				}}
			/>
			<PageToast toast={toast} />
		</AdminFrame>
	);
}
