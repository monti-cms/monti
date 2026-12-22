import type { Folder } from "../../../data/types.ts";

// 목록 · 미디어 · 미디어 피커가 항목 위에 보이는 직속 하위 폴더.

/** 한 폴더의 직속 하위 폴더를 이름순(숫자는 크기대로)으로. */
export function childFolders(folders: readonly Folder[], parentId: string | null): Folder[] {
	return folders
		.filter((folder) => folder.parent_id === parentId)
		.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** 표 · 선반 위에 서는 폴더 묶음: 상위 폴더로 항목과 직속 하위 폴더 전부. */
export interface FolderListing {
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
}
