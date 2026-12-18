import type { EntryListInput } from "../../../data/types.ts";
import type { ColumnDef } from "./columns.ts";
import type { RowStatus } from "./rows.ts";

/** core `searchInput` 최대 길이 상한. */
const MAX_SEARCH_LENGTH = 200;

/** 목록 조회 쿼리 조립에 필요한 화면 상태. */
export interface ListQueryState {
	collection: string;
	locale: string;
	isMultilingual: boolean;
	folderId: string | null;
	search?: string;
	/** 함께 고른 상태들. 비면 상태로 거르지 않는다. */
	status: readonly RowStatus[];
	fieldFilters: Record<string, readonly string[]>;
	columns: readonly ColumnDef[];
	sort: string;
	order: "asc" | "desc";
	page: number;
	pageSize: number;
}

/** 검색어 앞뒤 공백을 제거하고 비면 생략, 200자 초과분은 잘라낸다. */
export function normalizeSearch(raw: string | undefined): string | undefined {
	if (raw === undefined) return undefined;
	const trimmed = raw.trim();
	if (trimmed.length === 0) return undefined;
	return trimmed.slice(0, MAX_SEARCH_LENGTH);
}

/** 전체 글 수·쪽 번호·쪽 크기로 유효한 쪽 번호와 표시 범위를 계산한다. */
export function clampPagination(
	total: number,
	page: number,
	pageSize: number,
): { page: number; totalPages: number; from: number; to: number } {
	const safeSize = Math.max(1, pageSize);
	if (total <= 0) return { page: 1, totalPages: 1, from: 0, to: 0 };
	const totalPages = Math.max(1, Math.ceil(total / safeSize));
	const clamped = Math.min(Math.max(1, Math.floor(page)), totalPages);
	const from = (clamped - 1) * safeSize + 1;
	const to = Math.min(clamped * safeSize, total);
	return { page: clamped, totalPages, from, to };
}

/** 검색어 또는 열 헤더 필터가 하나라도 활성화되었는지. */
export function hasActiveFilters(state: Pick<ListQueryState, "search" | "status" | "fieldFilters">): boolean {
	if (normalizeSearch(state.search) !== undefined || state.status.length > 0) return true;
	return Object.values(state.fieldFilters).some((values) => values.length > 0);
}

function buildWhere(
	fieldFilters: Record<string, readonly string[]>,
	columns: readonly ColumnDef[],
): EntryListInput["where"] {
	const colMap = new Map(columns.map((col) => [col.key, col]));
	const where: Record<string, { eq?: string | boolean; in?: string[] }> = {};
	for (const [key, values] of Object.entries(fieldFilters)) {
		if (values.length === 0) continue;
		const col = colMap.get(key);
		if (col?.many) {
			where[key] = { in: [...values] };
		} else if (col?.fieldType === "boolean") {
			where[key] = { eq: values[0] === "true" };
		} else {
			where[key] = { eq: values[0] };
		}
	}
	return Object.keys(where).length > 0 ? where : undefined;
}

/** 목록 화면 상태에서 core `entries.list` 입력 파라미터를 조립한다. */
export function buildListQuery(state: ListQueryState): EntryListInput {
	const search = normalizeSearch(state.search);
	const where = buildWhere(state.fieldFilters, state.columns);
	const input: EntryListInput = {
		collection: state.collection,
		locale: state.locale,
		draft: true,
		sort: state.sort,
		order: state.order,
		limit: state.pageSize,
		offset: (Math.max(1, state.page) - 1) * state.pageSize,
	};
	if (state.isMultilingual) input.fallback = true;
	if (search === undefined) input.folder_id = state.folderId;
	if (search !== undefined) input.search = search;
	if (state.status.length > 0) input.publication = [...state.status];
	if (where !== undefined) input.where = where;
	return input;
}

/** 주소에 담기는 목록의 자리. */
export interface ListPlace {
	folder: string | null;
	q: string | null;
	page: number;
	locale: string | null;
}

function samePlace(a: ListPlace, b: ListPlace): boolean {
	return a.folder === b.folder && a.q === b.q && a.page === b.page && a.locale === b.locale;
}

/** 자리 일부를 바꾼 다음 자리. 쪽 말고 다른 것이 바뀌면 1쪽으로 간다. 바뀐 것이 없으면 `null`(이동하지 않는다). */
export function movePlace(current: ListPlace, patch: Partial<ListPlace>): ListPlace | null {
	const next = { ...current, ...patch };
	if (Object.keys(patch).some((key) => key !== "page")) next.page = 1;
	return samePlace(current, next) ? null : next;
}

/** 목록의 정렬. `null`이면 기본 정렬(만든 때 내림차순)이다. */
export interface ListSort {
	key: string;
	order: "asc" | "desc";
}

/** 열 이름을 누를 때의 다음 정렬: 다른 열이면 오름차순, 같은 열이면 오름 → 내림 → 기본. 만든 때는 오름과 내림만 오간다. */
export function cycleSort(sort: ListSort | null, key: string): ListSort | null {
	const current = sort ?? { key: "created_at", order: "desc" };
	if (current.key !== key) return { key, order: "asc" };
	if (current.order === "desc") return key === "created_at" ? { key, order: "asc" } : null;
	return key === "created_at" ? null : { key, order: "desc" };
}
