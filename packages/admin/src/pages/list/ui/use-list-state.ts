import { useCallback, useEffect, useRef, useState } from "react";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { type ColumnDef, type ColumnPrefs, moveColumn, toggleColumn } from "../model/columns.ts";
import { normalizeSearch } from "../model/query.ts";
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

const OPEN_OVERLAY_SELECTOR =
	'[data-slot="dialog-content"],[data-slot="alert-dialog-content"],[data-slot="popover-content"],[data-slot="dropdown-menu-content"],[data-slot="context-menu-content"]';

/** 목록 화면의 URL/내부 조회 상태, 필터·정렬·선택, 개인 보기 설정, Escape 해제를 관리한다. 컬렉션이 바뀌면 `ListPage`가 통째로 다시 그려 초기화한다. */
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
	onSearchChange?: (next: ListSearchPatch, options?: SearchChangeOptions) => void;
}) {
	const [listView, setListView] = usePref("listView");
	const [allColumnPrefs, setAllColumnPrefs] = usePref("listColumns");

	const [internalFolder, setInternalFolder] = useState<string | undefined>(folder);
	const [internalQ, setInternalQ] = useState<string | undefined>(q);
	const [internalPage, setInternalPage] = useState<number>(page ?? 1);
	const [internalLocale, setInternalLocale] = useState<string | undefined>(locale);

	const controlled = onSearchChange !== undefined;
	const activeFolder = controlled ? folder : internalFolder;
	const activeQ = controlled ? q : internalQ;
	const activePage = controlled ? (page ?? 1) : internalPage;
	const selectedLocale = controlled ? locale : internalLocale;

	const [statusFilter, setStatusFilter] = useState<readonly RowStatus[]>([]);
	const [fieldFilters, setFieldFilters] = useState<Record<string, readonly string[]>>({});
	const [sort, setSort] = useState("created_at");
	const [order, setOrder] = useState<"asc" | "desc">("desc");
	const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

	const updateSearch = useCallback(
		(patch: ListSearchPatch, options?: SearchChangeOptions) => {
			if (controlled) onSearchChange?.(patch, options);
			else {
				setInternalFolder(patch.folder);
				setInternalQ(patch.q);
				setInternalPage(patch.page ?? 1);
				setInternalLocale(patch.locale);
			}
		},
		[controlled, onSearchChange],
	);

	// 폴더·언어·검색·페이지 변경 시 체크박스 선택을 초기화한다(`ADM-LST-20.1`).
	const scopeKey = `${collection}|${activeFolder ?? ""}|${selectedLocale ?? ""}|${activeQ ?? ""}|${activePage}`;
	const prevScopeKey = useRef(scopeKey);
	useEffect(() => {
		if (prevScopeKey.current === scopeKey) return;
		prevScopeKey.current = scopeKey;
		setSelectedIds(new Set());
	}, [scopeKey]);

	// 열린 팝오버·대화상자가 없을 때 Escape 키로 선택을 해제한다(`ADM-LST-21.3`).
	useEffect(() => {
		if (selectedIds.size === 0) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || document.querySelector(OPEN_OVERLAY_SELECTOR)) return;
			setSelectedIds(new Set());
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [selectedIds.size]);

	const clearSelection = useCallback(() => setSelectedIds(new Set()), []);
	const setPage = useCallback(
		(nextPage: number) => {
			setSelectedIds(new Set());
			updateSearch({ folder: activeFolder, q: activeQ, page: nextPage, locale: selectedLocale });
		},
		[activeFolder, activeQ, selectedLocale, updateSearch],
	);
	const selectFolder = useCallback(
		(folderId: string | null) => {
			setSelectedIds(new Set());
			updateSearch({ folder: folderId ?? undefined, q: activeQ, page: 1, locale: selectedLocale });
		},
		[activeQ, selectedLocale, updateSearch],
	);
	// 조회 결과와 어긋난 자리(없는 폴더 · 범위 밖 쪽)를 바로잡는다. 사람이 고른 자리가 아니므로 기록을 덮는다.
	const correctPlace = useCallback(
		(place: { folder?: string; page: number }) => {
			setSelectedIds(new Set());
			updateSearch({ folder: place.folder, q: activeQ, page: place.page, locale: selectedLocale }, { replace: true });
		},
		[activeQ, selectedLocale, updateSearch],
	);
	const savedCols = allColumnPrefs[collection];

	return {
		activeFolder,
		activeQ,
		activePage,
		selectedLocale,
		statusFilter,
		fieldFilters,
		sort,
		order,
		selectedIds,
		pageSize: listView.pageSize,
		view: listView.view ?? "list",
		savedCols,
		clearSelection,
		setPage,
		correctPlace,
		setPageSize: (nextSize: 25 | 50 | 100) => {
			setListView({ ...listView, pageSize: nextSize });
			setSelectedIds(new Set());
			updateSearch({ folder: activeFolder, q: activeQ, page: 1, locale: selectedLocale });
		},
		setView: (nextView: "list" | "sheet") => setListView({ ...listView, view: nextView }),
		selectFolder,
		selectLocale: (nextLocale: string) => {
			setSelectedIds(new Set());
			updateSearch({ folder: activeFolder, q: activeQ, page: 1, locale: nextLocale });
		},
		submitSearch: (raw: string) => {
			setSelectedIds(new Set());
			updateSearch({ folder: activeFolder, q: normalizeSearch(raw), page: 1, locale: selectedLocale });
		},
		setStatusFilter: (next: RowStatus[]) => {
			setStatusFilter(next);
			setSelectedIds(new Set());
			if (activePage !== 1) updateSearch({ folder: activeFolder, q: activeQ, page: 1, locale: selectedLocale });
		},
		setFieldFilter: (key: string, values: string[]) => {
			setFieldFilters((prev) => {
				const next = { ...prev };
				if (values.length === 0) delete next[key];
				else next[key] = values;
				return next;
			});
			setSelectedIds(new Set());
			if (activePage !== 1) updateSearch({ folder: activeFolder, q: activeQ, page: 1, locale: selectedLocale });
		},
		clearAllFilters: () => {
			setStatusFilter([]);
			setFieldFilters({});
			setSelectedIds(new Set());
			updateSearch({ folder: activeFolder, q: undefined, page: 1, locale: selectedLocale });
		},
		toggleSort: (key: string) => {
			if (sort === key) {
				if (key === "created_at") {
					setOrder((prev) => (prev === "asc" ? "desc" : "asc"));
				} else if (order === "asc") {
					setOrder("desc");
				} else {
					setSort("created_at");
					setOrder("desc");
				}
			} else {
				setSort(key);
				setOrder("asc");
			}
			setSelectedIds(new Set());
			if (activePage !== 1) updateSearch({ folder: activeFolder, q: activeQ, page: 1, locale: selectedLocale });
		},
		setColumnSort: (key: string, nextOrder: "asc" | "desc" | null) => {
			if (nextOrder === null) {
				setSort("created_at");
				setOrder("desc");
			} else {
				setSort(key);
				setOrder(nextOrder);
			}
			setSelectedIds(new Set());
			if (activePage !== 1) updateSearch({ folder: activeFolder, q: activeQ, page: 1, locale: selectedLocale });
		},
		toggleSelectAll: (ids: readonly string[], checked: boolean) => setSelectedIds(checked ? new Set(ids) : new Set()),
		toggleSelect: (id: string, checked: boolean) =>
			setSelectedIds((prev) => {
				const next = new Set(prev);
				if (checked) next.add(id);
				else next.delete(id);
				return next;
			}),
		toggleColumn: (columns: readonly ColumnDef[], key: string) => {
			const base = savedCols ?? initialColumnPrefs(columns);
			const next = toggleColumn(columns, base, key);
			if (next !== base) setAllColumnPrefs({ ...allColumnPrefs, [collection]: next });
		},
		moveColumn: (columns: readonly ColumnDef[], key: string, direction: -1 | 1) => {
			const base = savedCols ?? initialColumnPrefs(columns);
			const next = moveColumn(columns, base, key, direction);
			if (next !== base) setAllColumnPrefs({ ...allColumnPrefs, [collection]: next });
		},
		setColumnWidths: (columns: readonly ColumnDef[], widths: Record<string, number>) => {
			const base = savedCols ?? initialColumnPrefs(columns);
			setAllColumnPrefs({ ...allColumnPrefs, [collection]: { ...base, widths } });
		},
		resetColumnWidths: (columns: readonly ColumnDef[]) => {
			if (!savedCols) return;
			const base = savedCols ?? initialColumnPrefs(columns);
			setAllColumnPrefs({ ...allColumnPrefs, [collection]: { ...base, widths: {} } });
		},
		resetColumns: () => {
			const next = { ...allColumnPrefs };
			delete next[collection];
			setAllColumnPrefs(next);
		},
	};
}
