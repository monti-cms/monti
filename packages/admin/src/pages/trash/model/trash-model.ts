import type { TrashItem } from "../../../data/types.ts";

// 휴지통 화면의 순수 계산: 종류·검색 필터, 정렬, 일괄 복원 호출 순서.

export type TrashKindFilter = TrashItem["kind"] | "all";
export type TrashSortKey = "trashed_at" | "name";
export type TrashSortOrder = "asc" | "desc";

export interface TrashFilter {
	kind: TrashKindFilter;
	search: string;
}

/** 종류 필터와 이름 검색(앞뒤 공백 정리 · 대소문자 무시)으로 휴지통 항목을 거른다. */
export function filterTrashItems(items: readonly TrashItem[], { kind, search }: TrashFilter): TrashItem[] {
	const query = search.trim().toLowerCase();
	return items.filter((item) => {
		if (kind !== "all" && item.kind !== kind) return false;
		if (query.length === 0) return true;
		return item.name?.toLowerCase().includes(query) ?? false;
	});
}

function normalizedName(name: string | null): string {
	return name === null ? "" : name.trim();
}

function compareByName(a: TrashItem, b: TrashItem, order: TrashSortOrder): number {
	const left = normalizedName(a.name);
	const right = normalizedName(b.name);
	const emptyDiff = Number(left === "") - Number(right === "");
	if (emptyDiff !== 0) return emptyDiff;
	const diff = left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
	return order === "asc" ? diff : -diff;
}

/** 지운 날 또는 이름 기준으로 휴지통 항목을 정렬한 새 배열을 돌려준다. 이름 없는 항목은 항상 뒤다. */
export function sortTrashItems(items: readonly TrashItem[], sort: TrashSortKey, order: TrashSortOrder): TrashItem[] {
	return [...items].sort((a, b) => {
		if (sort === "name") return compareByName(a, b, order);
		const diff = Date.parse(a.trashed_at) - Date.parse(b.trashed_at);
		return order === "asc" ? diff : -diff;
	});
}

/**
 * 일괄 복원 호출 순서를 정한다: `trashed_at` 최신순, 시각이 같으면 폴더 우선.
 * 먼저 버린 글이 그 상위 폴더보다 먼저 복원돼 대체 폴더가 생기고 원래 폴더에 `-2`가 붙는 분할을 막는다.
 */
export function orderForRestore(items: readonly TrashItem[]): TrashItem[] {
	return [...items].sort((a, b) => {
		const diff = Date.parse(b.trashed_at) - Date.parse(a.trashed_at);
		if (diff !== 0) return diff;
		return Number(b.kind === "folder") - Number(a.kind === "folder");
	});
}

/** 복원할 때 발행 글이 초안으로 돌아올 수 있는 항목인지 판정한다(글 또는 미디어가 아닌 컬렉션 폴더). */
export function mayRestoreEntries(item: TrashItem): boolean {
	return item.kind === "entry" || (item.kind === "folder" && item.scope !== "media");
}
