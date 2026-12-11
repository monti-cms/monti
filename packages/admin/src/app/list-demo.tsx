import {
	filterEntries,
	folderPath,
	folderSubtree,
	folderTree,
	pageOf,
	sortEntries,
	titleOf,
} from "../fixtures/query.ts";
import { FIXTURE_NOW } from "../fixtures/scenarios.ts";
import { rangeStart } from "../format/date.ts";
import { useMessages } from "../i18n/i18n.tsx";
import { columnsOf, shownColumns } from "../screens/list/columns.ts";
import { sortOf } from "../screens/list/head.tsx";
import { ListView } from "../screens/list/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { useDemoWrites, useFixtures } from "./demo.tsx";
import type { ListSearch } from "./search.ts";

export interface ListDemoProps {
	collection: string;
	state: ListSearch;
	onState: (next: ListSearch) => void;
	entryHref: (id: string) => string;
	folderHref: (id: string | null) => string;
	onNew: (template?: string) => void;
	defaultSelected?: readonly string[];
	defaultSearchOpen?: boolean;
}

/**
 * 글 목록의 데모 컨테이너: fixture를 화면의 props로 바꾼다(core `entries.list`의 결과 자리). 거르기 · 찾기 · 정렬 · 쪽 자르기는
 * `fixtures/query.ts`의 간단한 도우미이고, 쓰기는 데모 사본(`useDemoWrites`)을 바꿔 사이드바의 수가 따라온다.
 */
export function ListDemo({ collection, state, onState, ...rest }: ListDemoProps) {
	const fixtures = useFixtures();
	const writes = useDemoWrites();
	const messages = useMessages();
	const [language] = usePref("language");
	const [view, setView] = usePref("listView");
	const [saved, setSaved] = usePref("listColumns");
	const schema = fixtures.schema.collections[collection];
	const folders = fixtures.folders.filter((folder) => folder.scope === collection);
	const openFolder = folders.find((folder) => folder.id === state.folder);
	const path = openFolder ? folderPath(folders, openFolder.id) : [];

	const searching = (state.q ?? "").trim() !== "";
	const applied = searching || state.status || state.locale || state.date || Object.keys(state.rel ?? {}).length > 0;
	const everywhere = searching && state.scope === "all";
	const matched = filterEntries(fixtures.entries, {
		collection,
		status: state.status,
		locale: state.locale,
		rel: state.rel,
		from: state.date ? rangeStart(state.date, FIXTURE_NOW) : undefined,
		q: state.q,
		in: state.in,
		...(applied
			? openFolder && !everywhere
				? { folders: folderSubtree(folders, openFolder.id) }
				: {}
			: { folder: openFolder?.id ?? null }),
	});
	const { sort, order } = sortOf(state);
	const page = pageOf(sortEntries(matched, sort, order, language), state.page ?? 1, view.pageSize);

	const t = messages.list;
	const { all, defaults } = columnsOf(schema ?? { fields: {} }, t);
	const mine = saved[collection] ?? { shown: null, widths: {} };
	const columns = shownColumns(all, defaults, mine.shown);
	const save = (next: Partial<typeof mine>) => setSaved({ ...saved, [collection]: { ...mine, ...next } });
	const ids = columns.map((column) => column.id as string);

	const display = new Intl.DisplayNames([language], { type: "language" });
	const relationOptions: Record<string, { id: string; label: string }[]> = {};
	for (const [field, spec] of Object.entries(schema?.fields ?? {}))
		if (spec.type === "relation")
			relationOptions[field] = fixtures.entries
				.filter((entry) => entry.collection === spec.to)
				.map((entry) => ({ id: entry.id, label: titleOf(entry) || t.untitled }));

	return (
		<ListView
			{...rest}
			collectionLabel={schema?.label ?? collection}
			path={path}
			folders={folders
				.filter((folder) => folder.parent_id === (openFolder?.id ?? null))
				.sort((a, b) => a.name.localeCompare(b.name, language))}
			entries={page.items}
			total={page.total}
			collectionTotal={fixtures.entries.filter((entry) => entry.collection === collection).length}
			page={Math.min(state.page ?? 1, page.pages)}
			pages={page.pages}
			pageSize={view.pageSize}
			onPageSize={(pageSize) => {
				setView({ ...view, pageSize });
				onState({ ...state, page: undefined });
			}}
			state={state}
			onState={onState}
			columns={columns}
			hiddenColumns={all.filter((column) => !ids.includes(column.id))}
			widths={mine.widths}
			onWidth={(id, value) => {
				const { [id]: _old, ...widths } = mine.widths;
				save({ widths: value === undefined ? widths : { ...widths, [id]: value } });
			}}
			onShowColumn={(id) => save({ shown: [...ids, id] })}
			onHideColumn={(id) => save({ shown: ids.filter((each) => each !== id) })}
			relationOptions={relationOptions}
			names={Object.fromEntries(fixtures.entries.map((entry) => [entry.id, titleOf(entry) || t.untitled]))}
			locales={fixtures.schema.locales.map((code) => ({ code, name: display.of(code) ?? code }))}
			folderTree={[{ id: null, name: "", depth: 0 }, ...folderTree(folders, language)]}
			templates={fixtures.templates.filter((template) => template.collection === collection)}
			now={FIXTURE_NOW}
			onMove={writes.move}
			onPublish={writes.publish}
			onUnpublish={writes.unpublish}
			onTrash={writes.trash}
			onTrashFolder={writes.trashFolder}
		/>
	);
}
