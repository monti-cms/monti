import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import type { Entry, PublicationState } from "../data/types.ts";
import { filterEntries, pageOf } from "../fixtures/query.ts";
import { shortDate } from "../i18n/format.ts";
import { useMessages } from "../i18n/i18n.tsx";
import {
	type BulkAction,
	CollectionListView,
	type ListRow,
	type PageSize,
	type StatusFilter,
} from "../screens/collection-list/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { AiLauncher } from "./ai-dock.tsx";
import { folderPath, NEW_ENTRY, relationNames, statusOf, titleOf, useFixtures } from "./demo.tsx";

// 컬렉션 목록의 데모 컨테이너: fixture에서 줄을 만들고, 거르기 · 폴더 · 쪽은 주소(`?status&folder&q&page`)에,
// 한 쪽의 행 수는 개인 설정에 둔다. 일괄 작업은 이 화면 안에서만 데모 데이터에 덧입힌다(서버가 오면 Operation이 맡는다).

/** 데모의 일괄 작업 결과: 글마다 바뀐 상태 · 폴더 · 휴지통. */
type Changes = Record<string, { status?: PublicationState; folder?: string | null; trashed?: boolean }>;

function applyChanges(entries: readonly Entry[], changes: Changes): Entry[] {
	return entries.flatMap((entry) => {
		const change = changes[entry.id];
		if (change === undefined) return [entry];
		if (change.trashed) return [];
		return [
			{
				...entry,
				folder_id: change.folder === undefined ? entry.folder_id : change.folder,
				locales:
					change.status === undefined ? entry.locales : { ...entry.locales, [entry.source_locale]: change.status },
			},
		];
	});
}

export function CollectionListRoute() {
	const fixtures = useFixtures();
	const messages = useMessages();
	const navigate = useNavigate();
	const { collection } = useParams({ from: "/frame/c/$collection" });
	const search = useSearch({ from: "/frame/c/$collection" });
	const [listView, setListView] = usePref("listView");
	const [language] = usePref("language");
	const [changes, setChanges] = useState<Changes>({});

	const schema = fixtures.schema.collections[collection];
	const templates = fixtures.templates.filter((template) => template.collection === collection);
	const label = schema?.label ?? collection;
	const entries = useMemo(
		() => applyChanges(fixtures.entries, changes).filter((entry) => entry.collection === collection),
		[fixtures.entries, changes, collection],
	);
	const folders = fixtures.folders.filter((folder) => folder.scope === collection);
	const folder = search.folder !== undefined && search.folder !== "root" ? search.folder : undefined;
	const q = search.q ?? "";
	const status: StatusFilter = search.status ?? "all";
	const filtered = q !== "" || status !== "all";
	// 맨 위에서 거르면 컬렉션 전체에서, 폴더 안에서는 그 폴더에서 찾는다.
	const scope = filterEntries(entries, { q, folder: folder ?? (filtered ? undefined : null) });
	const matched = status === "all" ? scope : scope.filter((entry) => statusOf(entry) === status);
	const page = pageOf(matched, search.page ?? 1, listView.pageSize);
	const current = Math.min(search.page ?? 1, page.pages);

	/** 주소의 거르기를 바꾼다. 찾는 말은 글자마다 바뀌므로 방문 기록을 쌓지 않고 바꿔 쓴다(`replace`). */
	const go = (next: { folder?: string; q?: string; status?: PublicationState; page?: number }, replace = false) =>
		navigate({ to: "/c/$collection", params: { collection }, search: next, replace });
	const keep = { folder, q: q || undefined, status: search.status };

	const rows: ListRow[] = page.items.map((entry) => ({
		id: entry.id,
		title: titleOf(entry),
		slug: entry.slug,
		href: `#/c/${encodeURIComponent(collection)}/${entry.id}`,
		cells:
			collection === "posts"
				? [
						relationNames(fixtures, entry.fields.tags).join(", "),
						relationNames(fixtures, entry.fields.author).join(", "),
					]
				: collection === "people"
					? [String(entry.fields.role ?? "")]
					: [],
		locales: Object.entries(entry.locales).map(([code, state]) => ({ code, status: state })),
		updated: shortDate(entry.updated_at, language),
	}));
	const columns =
		collection === "posts"
			? [messages.list.columns.tags, messages.list.columns.author]
			: collection === "people"
				? [messages.list.columns.role]
				: [];
	const counts = (value: StatusFilter) =>
		value === "all" ? scope.length : scope.filter((entry) => statusOf(entry) === value).length;

	const bulk = (action: BulkAction, ids: readonly string[]) =>
		setChanges((prev) => {
			const next = { ...prev };
			for (const id of ids) {
				const change =
					action.kind === "move"
						? { folder: action.folder }
						: action.kind === "trash"
							? { trashed: true }
							: { status: action.kind === "publish" ? ("published" as const) : ("draft" as const) };
				next[id] = { ...next[id], ...change };
			}
			return next;
		});

	return (
		<CollectionListView
			title={label}
			total={entries.length}
			query={q}
			onQueryChange={(value) => go({ ...keep, q: value || undefined, page: undefined }, true)}
			status={status}
			statusCounts={{
				all: counts("all"),
				published: counts("published"),
				changed: counts("changed"),
				draft: counts("draft"),
			}}
			onStatusChange={(value) => go({ ...keep, status: value === "all" ? undefined : value, page: undefined })}
			path={[
				{ id: null, name: label },
				...folderPath(folders, folder).map((step) => ({ id: step.id, name: step.name })),
			]}
			onFolderOpen={(id) => go({ folder: id ?? undefined })}
			folders={
				filtered
					? []
					: folders
							.filter((child) => child.parent_id === (folder ?? null))
							.map((child) => ({
								id: child.id,
								name: child.name,
								count: entries.filter((entry) => entry.folder_id === child.id).length,
							}))
			}
			columns={columns}
			rows={rows}
			filtered={filtered}
			onClearFilters={() => go({ folder })}
			templates={templates.map((template) => template.name)}
			onCreate={(name) =>
				navigate({
					to: "/c/$collection/$id",
					params: { collection, id: NEW_ENTRY },
					search: { template: templates.find((template) => template.name === name)?.id },
				})
			}
			moveTargets={folders.map((target) => ({ id: target.id, name: target.name }))}
			onBulk={bulk}
			range={{
				from: page.total === 0 ? 0 : (current - 1) * listView.pageSize + 1,
				to: Math.min(current * listView.pageSize, page.total),
				total: page.total,
			}}
			page={current}
			pages={page.pages}
			onPageChange={(next) => go({ ...keep, page: next })}
			pageSize={listView.pageSize}
			onPageSizeChange={(pageSize: PageSize) => {
				setListView({ ...listView, pageSize });
				go({ ...keep, page: undefined });
			}}
			headerEnd={<AiLauncher />}
		/>
	);
}
