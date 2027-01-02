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

type FolderChildren = ReadonlyMap<string | null, readonly Folder[]>;

/** 같은 깊이의 폴더가 들어온 순서를 유지한 자식 색인을 메뉴와 이동 금지 대상이 함께 쓴다. */
export function indexFolderTree(folders: readonly Folder[]) {
	const children = new Map<string | null, Folder[]>();
	for (const folder of folders) {
		const siblings = children.get(folder.parent_id);
		if (siblings) siblings.push(folder);
		else children.set(folder.parent_id, [folder]);
	}
	return {
		rows: () => orderedRows(folders, children),
		blockedIds: (rootIds: readonly string[]) => blockedIds(children, rootIds),
	};
}

/** 선택한 폴더 자신과 하위 폴더는 이동 목적지가 될 수 없다. */
function blockedIds(children: FolderChildren, rootIds: readonly string[]): Set<string> {
	const blocked = new Set(rootIds);
	const pending = [...blocked];
	for (const id of pending) {
		for (const child of children.get(id) ?? []) {
			if (blocked.has(child.id)) continue;
			blocked.add(child.id);
			pending.push(child.id);
		}
	}
	return blocked;
}

/** 스택에는 형제를 역순으로 쌓아 앞에 있던 형제와 그 하위를 먼저 표시한다. */
function orderedRows(folders: readonly Folder[], children: FolderChildren): FolderTreeRow[] {
	const pending: FolderTreeRow[] = [];
	const pushChildren = (parentId: string | null, depth: number, parentName?: string) => {
		const siblings = children.get(parentId);
		if (!siblings) return;
		for (let i = siblings.length - 1; i >= 0; i--) pending.push({ folder: siblings[i], depth, parentName });
	};
	const rows: FolderTreeRow[] = [];
	const seen = new Set<string>();
	pushChildren(null, 0);
	for (let row = pending.pop(); row; row = pending.pop()) {
		if (seen.has(row.folder.id)) continue;
		seen.add(row.folder.id);
		rows.push(row);
		pushChildren(row.folder.id, row.depth + 1, row.folder.name);
	}
	for (const folder of folders) {
		if (!seen.has(folder.id)) rows.push({ folder, depth: 0 });
	}
	return rows;
}
