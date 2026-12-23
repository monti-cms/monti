import type { Folder } from "../../../data/types.ts";

// 경로 표시 · 폴더 트리 드롭다운 · 이동 창이 쓰는 폴더 트리 계산.

/** 폴더 하나에서 맨 위까지의 길(맨 위가 앞). 없는 id면 빈 길이다. */
export function folderPath(folders: readonly Folder[], id: string | undefined): Folder[] {
	const path: Folder[] = [];
	let current = folders.find((folder) => folder.id === id);
	while (current !== undefined) {
		path.unshift(current);
		const parent = current.parent_id;
		current = parent === null ? undefined : folders.find((folder) => folder.id === parent);
	}
	return path;
}

/** 폴더 트리 드롭다운 깊이별 들여쓰기 클래스(4단계부터 고정). */
export const FOLDER_TREE_OFFSET = ["", "ms-2", "ms-5", "ms-8"] as const;

export interface FolderTreeRow {
	folder: Folder;
	depth: number;
	parentName?: string;
}

/** `rootIds`의 폴더들과 그 모든 하위 폴더의 id(제 안으로 옮기지 못하게 막는 데 쓴다). */
export function collectSelfAndDescendantIds(folders: readonly Folder[], rootIds: readonly string[]): Set<string> {
	const blocked = new Set<string>(rootIds);
	let grew = true;
	while (grew) {
		grew = false;
		for (const folder of folders) {
			if (folder.parent_id !== null && blocked.has(folder.parent_id) && !blocked.has(folder.id)) {
				blocked.add(folder.id);
				grew = true;
			}
		}
	}
	return blocked;
}

/** 평면 폴더 목록을 부모-자식 깊이 순으로 펼쳐 트리 드롭다운에 쓸 행 목록을 만든다. */
export function flattenFolderTree(folders: readonly Folder[]): FolderTreeRow[] {
	const byId = new Map(folders.map((item) => [item.id, item]));
	const result: FolderTreeRow[] = [];
	const visited = new Set<string>();
	const visit = (parentId: string | null, depth: number) => {
		for (const folder of folders) {
			if (folder.parent_id !== parentId || visited.has(folder.id)) continue;
			visited.add(folder.id);
			const parentName = folder.parent_id ? byId.get(folder.parent_id)?.name : undefined;
			result.push({ folder, depth, parentName });
			visit(folder.id, depth + 1);
		}
	};
	visit(null, 0);
	for (const folder of folders) {
		if (!visited.has(folder.id)) result.push({ folder, depth: 0 });
	}
	return result;
}
