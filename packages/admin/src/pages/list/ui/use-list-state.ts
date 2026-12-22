import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { type ColumnDef, type ColumnPrefs, moveColumn, toggleColumn } from "../model/columns.ts";
import { cycleSort, type ListPlace, type ListSearch, movePlace, normalizeSearch, placeOf } from "../model/query.ts";
import type { RowStatus } from "../model/rows.ts";

function initialColumnPrefs(columns: readonly ColumnDef[]): ColumnPrefs {
	return {
		order: columns.map((col) => col.key),
		hidden: columns.filter((col) => !col.defaultVisible).map((col) => col.key),
		widths: {},
	};
}

/** 목록 화면의 주소 조건(폴더 · 검색 · 필터 · 정렬 · 언어)과 개인 보기 설정을 관리한다. 조건은 주소에만 있고 화면이 따로 갖지 않는다. */
export function useListState({
	collection,
	search,
	onSearchChange,
}: {
	collection: string;
	search: ListSearch;
	onSearchChange: (next: ListSearch, options?: SearchChangeOptions) => void;
}) {
	const [listView, setListView] = usePref("listView");
	const [allColumnPrefs, setAllColumnPrefs] = usePref("listColumns");
	const place = placeOf(search);
	const go = (patch: Partial<ListPlace>, options?: SearchChangeOptions) => {
		const next = movePlace(search, patch);
		if (next) onSearchChange(next, options);
	};
	const savedCols = allColumnPrefs[collection];
	const saveCols = (next: ColumnPrefs) => setAllColumnPrefs({ ...allColumnPrefs, [collection]: next });

	return {
		place,
		view: listView.view,
		savedCols,
		// 조회 결과와 어긋난 자리(없는 폴더)를 바로잡는다. 사람이 고른 자리가 아니므로 기록을 덮는다.
		correctPlace: (patch: Partial<ListPlace>) => go(patch, { replace: true }),
		setView: (nextView: "list" | "sheet") => setListView({ view: nextView }),
		selectFolder: (folderId: string | null) => go({ folder: folderId }),
		selectLocale: (nextLocale: string) => go({ locale: nextLocale }),
		submitSearch: (raw: string) => go({ q: normalizeSearch(raw) ?? null }),
		setStatusFilter: (next: RowStatus[]) => go({ status: next }),
		setFieldFilter: (key: string, values: string[]) => go({ where: { ...place.where, [key]: values } }),
		clearAllFilters: () => go({ q: null, status: [], where: {} }),
		toggleSort: (key: string) => go({ sort: cycleSort(place.sort, key) }),
		setColumnSort: (key: string, order: "asc" | "desc" | null) => go({ sort: order === null ? null : { key, order } }),
		toggleColumn: (columns: readonly ColumnDef[], key: string) => {
			const base = savedCols ?? initialColumnPrefs(columns);
			const next = toggleColumn(columns, base, key);
			if (next !== base) saveCols(next);
		},
		moveColumn: (columns: readonly ColumnDef[], key: string, direction: -1 | 1) => {
			const base = savedCols ?? initialColumnPrefs(columns);
			const next = moveColumn(columns, base, key, direction);
			if (next !== base) saveCols(next);
		},
		setColumnWidths: (columns: readonly ColumnDef[], widths: Record<string, number>) => {
			const base = savedCols ?? initialColumnPrefs(columns);
			saveCols({ ...base, widths });
		},
		resetColumnWidths: () => {
			if (savedCols) saveCols({ ...savedCols, widths: {} });
		},
		resetColumns: () => {
			const next = { ...allColumnPrefs };
			delete next[collection];
			setAllColumnPrefs(next);
		},
	};
}
