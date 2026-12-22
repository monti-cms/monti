import type { Folder } from "../../../data/types.ts";

// 목록과 미디어의 표에서 폴더와 항목(글 · 파일)을 함께 고른 것.

export type HeaderCheckState = "none" | "some" | "all";

/** 헤더 전체 선택 체크박스의 상태. `rows`는 지금 화면에 불러온 고를 수 있는 줄(폴더와 항목)이다. */
export function headerCheckState(rows: readonly { id: string }[], selectedIds: ReadonlySet<string>): HeaderCheckState {
	const count = rows.filter((row) => selectedIds.has(row.id)).length;
	if (count === 0) return "none";
	return count === rows.length ? "all" : "some";
}

/** 옮길 폴더와 항목. */
export interface MoveRequest {
	folderIds: readonly string[];
	itemIds: readonly string[];
	/** 모두가 지금 들어 있는 폴더(`null`은 최상위). 여러 폴더에 흩어져 있으면(전체 검색 결과) 없다. */
	from: string | null | undefined;
}

export function moveRequest(
	folders: readonly Pick<Folder, "id" | "parent_id">[],
	items: readonly { id: string; folder_id: string | null }[],
): MoveRequest {
	const places = new Set([...folders.map((folder) => folder.parent_id), ...items.map((item) => item.folder_id)]);
	const [from] = places;
	return {
		folderIds: folders.map((folder) => folder.id),
		itemIds: items.map((item) => item.id),
		from: places.size === 1 ? from : undefined,
	};
}
