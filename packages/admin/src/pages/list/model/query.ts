import type { EntryListInput } from "../../../data/types.ts";
import type { ColumnDef } from "./columns.ts";
import { ROW_STATUSES, type RowStatus } from "./rows.ts";

/** core `searchInput` 최대 길이 상한. */
const MAX_SEARCH_LENGTH = 200;

/** 한 번에 이어 불러오는 글 수. */
const BATCH_SIZE = 50;

/** 목록을 거르고 늘어놓는 조건. 주소에서 온 값이라 `pickListFilters`를 거치기 전에는 틀린 값이 섞일 수 있다. */
interface ListFilters {
	/** 함께 고른 상태들. 비면 상태로 거르지 않는다. */
	status: readonly string[];
	fieldFilters: Record<string, readonly string[]>;
	sort: string;
	order: "asc" | "desc";
}

/** 목록 조회 쿼리 조립에 필요한 화면 상태. */
export interface ListQueryState extends ListFilters {
	collection: string;
	locale: string;
	isMultilingual: boolean;
	folderId: string | null;
	search?: string;
	columns: readonly ColumnDef[];
	limit?: number;
	offset?: number;
}

/** 검색어 앞뒤 공백을 제거하고 비면 생략, 200자 초과분은 잘라낸다. */
export function normalizeSearch(raw: string | undefined): string | undefined {
	if (raw === undefined) return undefined;
	const trimmed = raw.trim();
	if (trimmed.length === 0) return undefined;
	return trimmed.slice(0, MAX_SEARCH_LENGTH);
}

/** 검색어 또는 열 헤더 필터가 하나라도 활성화되었는지. */
export function hasActiveFilters(state: Pick<ListQueryState, "search" | "status" | "fieldFilters">): boolean {
	if (normalizeSearch(state.search) !== undefined || state.status.length > 0) return true;
	return Object.values(state.fieldFilters).some((values) => values.length > 0);
}

const ENTRY_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 열의 종류에 맞는 값만 남긴다. core는 글 id가 아닌 관계 값이나 없는 선택지가 하나라도 섞이면 조회 전체를 거절한다. */
function usableValues({ fieldType, options }: ColumnDef, values: readonly string[]): readonly string[] {
	if (fieldType === "relation") return values.filter((value) => ENTRY_ID.test(value));
	if (fieldType === "boolean") return values.filter((value) => value === "true" || value === "false");
	if (options) return values.filter((value) => options.includes(value));
	return values;
}

/** 거를 수 있는 필드 열의 쓸 수 있는 값만 남기고, 남은 값이 없는 열은 뺀다. */
function pickFieldFilters(
	fieldFilters: ListFilters["fieldFilters"],
	byKey: ReadonlyMap<string, ColumnDef>,
): ListFilters["fieldFilters"] {
	const picked = Object.entries(fieldFilters).flatMap(([key, values]) => {
		const col = byKey.get(key);
		const usable = col?.filterable && col.kind !== "status" ? usableValues(col, values) : [];
		return usable.length > 0 ? [[key, usable] as const] : [];
	});
	return Object.fromEntries(picked);
}

/** 이 목록에서 쓸 수 있는 필터와 정렬만 남긴다. 주소에 모르는 값이 있어도 화면과 조회가 같은 조건을 쓴다. */
export function pickListFilters(
	{ status, fieldFilters, sort, order }: ListFilters,
	columns: readonly ColumnDef[],
	isMultilingual: boolean,
): ListFilters & { status: RowStatus[] } {
	const byKey = new Map(columns.map((col) => [col.key, col]));
	const known = byKey.get(sort)?.sortable;
	return {
		status: ROW_STATUSES.filter((item) => status.includes(item) && (isMultilingual || item !== "untranslated")),
		fieldFilters: pickFieldFilters(fieldFilters, byKey),
		sort: known ? sort : DEFAULT_SORT.key,
		order: known ? order : DEFAULT_SORT.order,
	};
}

function buildWhere(
	fieldFilters: Record<string, readonly string[]>,
	columns: readonly ColumnDef[],
): EntryListInput["where"] {
	const colMap = new Map(columns.map((col) => [col.key, col]));
	const where: Record<string, { eq?: string | boolean; in?: string[] }> = {};
	for (const [key, values] of Object.entries(fieldFilters)) {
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
	const { status, fieldFilters, sort, order } = pickListFilters(state, state.columns, state.isMultilingual);
	const where = buildWhere(fieldFilters, state.columns);
	const input: EntryListInput = {
		collection: state.collection,
		locale: state.locale,
		draft: true,
		sort,
		order,
		limit: state.limit ?? BATCH_SIZE,
		offset: state.offset ?? 0,
	};
	if (state.isMultilingual) input.fallback = true;
	if (search === undefined) input.folder_id = state.folderId;
	if (search !== undefined) input.search = search;
	if (status.length > 0) input.publication = status;
	if (where !== undefined) input.where = where;
	return input;
}

/** 목록의 정렬. `null`이면 기본 정렬(만든 때 내림차순)이다. */
export interface ListSort {
	key: string;
	order: "asc" | "desc";
}

const DEFAULT_SORT: ListSort = { key: "created_at", order: "desc" };

/** 주소에 적는 목록 조건(`#/c/:collection?folder&q&status&where&sort&order&locale`). 비었거나 기본인 것은 적지 않는다. */
export interface ListSearch {
	folder?: string;
	q?: string;
	status?: readonly string[];
	where?: Record<string, readonly string[]>;
	sort?: string;
	order?: "asc" | "desc";
	locale?: string;
}

/** 주소가 가리키는 목록의 자리. 적히지 않은 것은 빈 값이다. */
export interface ListPlace {
	folder: string | null;
	q: string | null;
	status: readonly string[];
	where: Record<string, readonly string[]>;
	sort: ListSort | null;
	locale: string | null;
}

/** 정렬의 한쪽만 적혀 있으면 만든 때는 내림차순, 다른 열은 오름차순으로 본다. */
function sortOf({ sort = DEFAULT_SORT.key, order }: ListSearch): ListSort | null {
	const isDefaultKey = sort === DEFAULT_SORT.key;
	const filled = { key: sort, order: order ?? (isDefaultKey ? DEFAULT_SORT.order : "asc") };
	return isDefaultKey && filled.order === DEFAULT_SORT.order ? null : filled;
}

/** 주소의 조건을 빈 값까지 채운 자리로 읽는다. */
export function placeOf(search: ListSearch): ListPlace {
	return {
		folder: search.folder ?? null,
		q: search.q ?? null,
		status: search.status ?? [],
		where: search.where ?? {},
		sort: sortOf(search),
		locale: search.locale ?? null,
	};
}

/** 자리를 주소에 적을 조건으로. 비었거나 기본인 것은 키째 뺀다. */
function searchOf({ folder, q, status, where, sort, locale }: ListPlace): ListSearch {
	const picked = Object.entries(where).filter(([, values]) => values.length > 0);
	const isDefaultSort = sort === null || (sort.key === DEFAULT_SORT.key && sort.order === DEFAULT_SORT.order);
	return {
		...(folder !== null && { folder }),
		...(q !== null && { q }),
		...(status.length > 0 && { status }),
		...(picked.length > 0 && { where: Object.fromEntries(picked) }),
		...(!isDefaultSort && { sort: sort.key, order: sort.order }),
		...(locale !== null && { locale }),
	};
}

/** 조건 일부를 바꾼 다음 주소. 바뀐 것이 없으면 `null`(이동하지 않는다). */
export function movePlace(search: ListSearch, patch: Partial<ListPlace>): ListSearch | null {
	const current = placeOf(search);
	const next = searchOf({ ...current, ...patch });
	return JSON.stringify(next) === JSON.stringify(searchOf(current)) ? null : next;
}

/** 열 이름을 누를 때의 다음 정렬: 다른 열이면 오름차순, 같은 열이면 오름 → 내림 → 기본. 만든 때는 오름과 내림만 오간다. */
export function cycleSort(sort: ListSort | null, key: string): ListSort | null {
	const current = sort ?? DEFAULT_SORT;
	if (current.key !== key) return { key, order: "asc" };
	if (current.order === "desc") return key === DEFAULT_SORT.key ? { key, order: "asc" } : null;
	return key === DEFAULT_SORT.key ? null : { key, order: "desc" };
}
