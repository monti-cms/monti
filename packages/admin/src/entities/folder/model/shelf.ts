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

/** 거르는 중의 폴더 묶음: 아무 폴더도 서지 않는다. */
export const NO_LISTING: FolderListing = { inSubfolder: false, parentFolderId: null, folders: [] };

/** 표의 한 줄: 상위 폴더로 · 하위 폴더 · 항목(글이나 파일). */
export type ListingRow<Item> =
	| { kind: "parent"; parentFolderId: string | null }
	| { kind: "folder"; folder: Folder }
	| { kind: "item"; item: Item };

/** 폴더 묶음과 항목을 보이는 차례대로 한 줄로 잇는다. */
export function listingRows<Item>(listing: FolderListing, items: readonly Item[]): ListingRow<Item>[] {
	const { inSubfolder, parentFolderId, folders } = listing;
	return [
		...(inSubfolder ? [{ kind: "parent" as const, parentFolderId }] : []),
		...folders.map((folder) => ({ kind: "folder" as const, folder })),
		...items.map((item) => ({ kind: "item" as const, item })),
	];
}
