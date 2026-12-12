import type { FilterChip, StatusTone } from "@monti-cms/shared-ui";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import type { Entry } from "../data/types.ts";
import { filterEntries, pageOf } from "../fixtures/query.ts";
import { useMessages } from "../i18n/i18n.tsx";
import { type ListRow, ListView } from "../screens/list/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { useFixtures } from "./demo.tsx";
import { shortDate } from "./format.ts";

/** 목록의 데모 컨테이너: 주소의 걸러내기 · 쪽을 읽어 fixture에서 한 쪽을 잘라 화면에 준다. */
export function ListRoute() {
	const fixtures = useFixtures();
	const m = useMessages().screens.list;
	const { collection: name } = useParams({ from: "/frame/c/$collection" });
	const search = useSearch({ from: "/frame/c/$collection" });
	const navigate = useNavigate({ from: "/c/$collection" });
	const [listView, setListView] = usePref("listView");
	const collection = fixtures.schema.collections[name];
	const fields = collection?.fields ?? {};
	const titleKey = "title" in fields ? "title" : "name";
	const fieldColumns = Object.entries(fields)
		.filter(([, field]) => field.type === "relation" || field.type === "select")
		.map(([id, field]) => ({ id, header: field.label ?? id }));
	const byId = new Map(fixtures.entries.map((entry) => [entry.id, entry]));
	const nameOf = (id: unknown) => {
		const found = typeof id === "string" ? byId.get(id) : undefined;
		return found === undefined ? "" : String(found.fields.title ?? found.fields.name ?? "");
	};
	const folderId = search.folder === "root" ? null : search.folder;
	const filtered = search.status !== undefined || search.locale !== undefined || search.q !== undefined;
	const all = filterEntries(fixtures.entries, {
		collection: name,
		status: search.status,
		locale: search.locale,
		q: search.q,
		folder: filtered ? folderId : (folderId ?? null),
	});
	const { items, total, pages } = pageOf(all, search.page ?? 1, listView.pageSize);
	const scopeFolders = fixtures.folders.filter((folder) => folder.scope === name);
	const folders = filtered
		? []
		: scopeFolders
				.filter((folder) => folder.parent_id === (folderId ?? null))
				.map((folder) => ({
					id: folder.id,
					name: folder.name,
					href: `#/c/${encodeURIComponent(name)}?folder=${encodeURIComponent(folder.id)}`,
				}));
	const rows: ListRow[] = items.map((entry: Entry) => ({
		id: entry.id,
		title: String(entry.fields[titleKey] ?? ""),
		slug: entry.slug,
		href: `#/c/${encodeURIComponent(name)}/${entry.id}`,
		status: entry.locales[entry.source_locale] as StatusTone,
		cells: Object.fromEntries(
			fieldColumns.map(({ id }) => {
				const value = entry.fields[id];
				const text = Array.isArray(value)
					? value.map(nameOf).join(", ")
					: fields[id]?.type === "select"
						? String(value ?? "")
						: nameOf(value);
				return [id, text];
			}),
		),
		locales: Object.entries(entry.locales).map(([code, state]) => ({ code, changed: state === "changed" })),
		updated: shortDate(entry.updated_at),
	}));
	const filters: FilterChip[] = [
		...(search.status ? [{ id: "status", label: m.filterStatus, value: m.statusLabels[search.status] }] : []),
		...(search.locale ? [{ id: "locale", label: m.filterLocale, value: search.locale.toUpperCase() }] : []),
		...(search.q ? [{ id: "q", label: m.filterSearch, value: search.q }] : []),
	];
	return (
		<ListView
			key={name + (search.folder ?? "")}
			title={collection?.label ?? name}
			fieldColumns={fieldColumns}
			titleHeader={titleKey}
			folders={folders}
			rows={rows}
			total={total}
			page={search.page ?? 1}
			pages={pages}
			pageSize={listView.pageSize}
			onPageSize={(pageSize) => {
				setListView({ ...listView, pageSize });
				navigate({ search: (prev) => ({ ...prev, page: undefined }) });
			}}
			onPage={(page) => navigate({ search: (prev) => ({ ...prev, page }) })}
			filters={filters}
			onRemoveFilter={(id) => navigate({ search: (prev) => ({ ...prev, [id]: undefined, page: undefined }) })}
			onClearFilters={() => navigate({ search: (prev) => ({ folder: prev.folder }) })}
			query={search.q}
			onQuery={(q) => navigate({ search: (prev) => ({ ...prev, q, page: undefined }) })}
			empty={fixtures.entries.every((entry) => entry.collection !== name)}
			templates={fixtures.templates.filter((template) => template.collection === name)}
			folderTargets={scopeFolders}
		/>
	);
}
