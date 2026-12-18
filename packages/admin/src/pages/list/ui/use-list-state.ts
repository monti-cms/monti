import { useState } from "react";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { type ColumnDef, type ColumnPrefs, moveColumn, toggleColumn } from "../model/columns.ts";
import { cycleSort, type ListPlace, type ListSort, movePlace, normalizeSearch } from "../model/query.ts";
import type { RowStatus } from "../model/rows.ts";

function initialColumnPrefs(columns: readonly ColumnDef[]): ColumnPrefs {
	return {
		order: columns.map((col) => col.key),
		hidden: columns.filter((col) => !col.defaultVisible).map((col) => col.key),
		widths: {},
	};
}

export interface ListSearchPatch {
	folder?: string;
	q?: string;
	page?: number;
	locale?: string;
}

/** 목록 화면의 주소 자리(폴더 · 검색 · 쪽 · 언어), 필터·정렬, 개인 보기 설정을 관리한다. 컬렉션이 바뀌면 `ListPage`가 통째로 다시 그려 초기화한다. */
export function useListState({
	collection,
	folder,
	q,
	page,
	locale,
	onSearchChange,
}: {
	collection: string;
	folder?: string;
	q?: string;
	page?: number;
	locale?: string;
	onSearchChange: (next: ListSearchPatch, options?: SearchChangeOptions) => void;
}) {
	const [listView, setListView] = usePref("listView");
	const [allColumnPrefs, setAllColumnPrefs] = usePref("listColumns");
	const [statusFilter, setStatusFilter] = useState<readonly RowStatus[]>([]);
	const [fieldFilters, setFieldFilters] = useState<Record<string, readonly string[]>>({});
	const [sortState, setSortState] = useState<ListSort | null>(null);

	const current: ListPlace = { folder: folder ?? null, q: q ?? null, page: page ?? 1, locale: locale ?? null };
	const go = (patch: Partial<ListPlace>, options?: SearchChangeOptions) => {
		const next = movePlace(current, patch);
		if (!next) return;
		const { folder: f, q: text, page: p, locale: l } = next;
		onSearchChange({ folder: f ?? undefined, q: text ?? undefined, page: p, locale: l ?? undefined }, options);
	};
	const savedCols = allColumnPrefs[collection];
	const saveCols = (next: ColumnPrefs) => setAllColumnPrefs({ ...allColumnPrefs, [collection]: next });

	return {
		activeFolder: folder,
		activeQ: q,
		activePage: current.page,
		selectedLocale: locale,
		statusFilter,
		fieldFilters,
		sort: sortState?.key ?? "created_at",
		order: sortState?.order ?? "desc",
		pageSize: listView.pageSize,
		view: listView.view ?? "list",
		savedCols,
		setPage: (nextPage: number) => go({ page: nextPage }),
		// 조회 결과와 어긋난 자리(없는 폴더 · 범위 밖 쪽)를 바로잡는다. 사람이 고른 자리가 아니므로 기록을 덮는다.
		correctPlace: (patch: Partial<ListPlace>) => go(patch, { replace: true }),
		setPageSize: (nextSize: 25 | 50 | 100) => {
			setListView({ ...listView, pageSize: nextSize });
			go({ page: 1 });
		},
		setView: (nextView: "list" | "sheet") => setListView({ ...listView, view: nextView }),
		selectFolder: (folderId: string | null) => go({ folder: folderId }),
		selectLocale: (nextLocale: string) => go({ locale: nextLocale }),
		submitSearch: (raw: string) => go({ q: normalizeSearch(raw) ?? null }),
		setStatusFilter: (next: RowStatus[]) => {
			setStatusFilter(next);
			go({ page: 1 });
		},
		setFieldFilter: (key: string, values: string[]) => {
			setFieldFilters((prev) => {
				const next = { ...prev };
				if (values.length === 0) delete next[key];
				else next[key] = values;
				return next;
			});
			go({ page: 1 });
		},
		clearAllFilters: () => {
			setStatusFilter([]);
			setFieldFilters({});
			go({ q: null });
		},
		toggleSort: (key: string) => {
			setSortState(cycleSort(sortState, key));
			go({ page: 1 });
		},
		setColumnSort: (key: string, nextOrder: "asc" | "desc" | null) => {
			setSortState(nextOrder === null ? null : { key, order: nextOrder });
			go({ page: 1 });
		},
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
