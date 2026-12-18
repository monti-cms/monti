import type { Folder } from "../../../data/types.ts";

// 목록 · 미디어 · 미디어 피커가 1쪽 위에 보이는 직속 하위 폴더의 차례와 접기.

/** 접을 때 보이는 폴더 수: 표는 5줄, 선반(그리드 · 시트 · 피커)은 7칸. */
export const FOLDER_LIMIT = { table: 5, shelf: 7 } as const;

/** 한 폴더의 직속 하위 폴더를 이름순(숫자는 크기대로)으로. */
export function childFolders(folders: readonly Folder[], parentId: string | null): Folder[] {
	return folders
		.filter((folder) => folder.parent_id === parentId)
		.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export interface CollapsedFolders {
	shown: Folder[];
	/** `모두 보기`/`접기` 토글이 필요한지. */
	toggle: boolean;
}

/**
 * 앞의 `limit`개만 보이고 나머지는 접는다. 하나만 숨게 되면 토글이 그 자리를 차지하므로 접지 않는다.
 * `keepId`(방금 만들거나 이름을 바꾼 폴더)는 접혀 있어도 보인다.
 */
export function collapseFolders(
	folders: readonly Folder[],
	limit: number,
	expanded: boolean,
	keepId?: string | null,
): CollapsedFolders {
	const shown = folders.filter((folder, index) => index < limit || folder.id === keepId);
	if (folders.length - shown.length <= 1) return { shown: [...folders], toggle: false };
	return { shown: expanded ? [...folders] : shown, toggle: true };
}
