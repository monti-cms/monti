// 코드 탐색기의 파일 트리. 코드 블록들의 경로(`title`)에서 폴더와 파일을 만든다.

/** 트리의 파일. */
export interface TreeFile {
	readonly kind: "file";
	readonly name: string;
	/** 다듬은 경로(`src/app/page.tsx`). 트리에 하나뿐이다. */
	readonly path: string;
	/** `buildTree`에 넘긴 목록에서의 차례. */
	readonly index: number;
	/** 보일 코드가 있는지. 없으면 이름만 보인다. */
	readonly selectable: boolean;
}

/** 트리의 폴더. 안의 것이 처음 나온 자리에 선다. */
export interface TreeFolder {
	readonly kind: "folder";
	readonly name: string;
	/** 다듬은 경로(`src/app`). 트리에 하나뿐이다. */
	readonly path: string;
	readonly children: readonly TreeNode[];
}

export type TreeNode = TreeFile | TreeFolder;

/** 트리에 넣을 것 하나: 적힌 경로와, 코드가 있는지. */
export interface TreeEntry {
	readonly path: string;
	readonly hasCode: boolean;
}

export interface BuiltTree {
	readonly nodes: readonly TreeNode[];
	/** 트리에 넣지 못한 것의 차례: 빈 경로, `..`, 코드가 든 폴더, 이미 있는 경로, 파일과 폴더의 이름이 겹친 것. */
	readonly rejected: readonly number[];
}

export interface ParsedPath {
	/** 차례로 이어지는 이름들. 쓸 수 없는 경로면 비어 있다. */
	readonly segments: readonly string[];
	/** `/`로 끝나 폴더를 가리키는지. */
	readonly isFolder: boolean;
}

/** 경로를 이름들로 나눈다. `./` · 앞뒤 `/` · 겹친 `/`는 정리하고, `..`이 있으면 쓸 수 없는 경로다. */
export function parsePath(path: string): ParsedPath {
	const names = path
		.split("/")
		.map((name) => name.trim())
		.filter((name) => name !== "" && name !== ".");
	return { segments: names.includes("..") ? [] : names, isFolder: path.trim().endsWith("/") };
}

/** 다듬은 경로. 쓸 수 없는 경로면 `null`이다. */
export const normalizePath = (path: string): string | null => parsePath(path).segments.join("/") || null;

/** `path`를 감싼 폴더들의 경로, 바깥부터. */
export function ancestorsOf(path: string): string[] {
	const names = path.split("/").slice(0, -1);
	return names.map((_, index) => names.slice(0, index + 1).join("/"));
}

/** 만드는 중인 폴더. */
interface OpenFolder extends TreeFolder {
	readonly children: (TreeFile | OpenFolder)[];
}

const childNamed = (folder: OpenFolder, name: string) => folder.children.find((each) => each.name === name);

/** `folder`에서 `path`까지의 폴더. 없으면 만들고, 가는 길에 같은 이름의 파일이 있으면 `null`이다. */
function folderAt(root: OpenFolder, path: string): OpenFolder | null {
	let folder = root;
	for (const each of [...ancestorsOf(path), path]) {
		const name = each.slice(each.lastIndexOf("/") + 1);
		const found = childNamed(folder, name);
		if (found?.kind === "file") return null;
		const next = found ?? { kind: "folder", name, path: each, children: [] };
		if (!found) folder.children.push(next);
		folder = next;
	}
	return folder;
}

/** `entry`를 트리에 넣는다. 넣지 못하면 `false`다. */
function place(root: OpenFolder, { path: written, hasCode }: TreeEntry, index: number): boolean {
	const { segments, isFolder } = parsePath(written);
	const name = segments.at(-1);
	if (name === undefined || (isFolder && hasCode)) return false;
	const path = segments.join("/");
	if (isFolder) return folderAt(root, path) !== null;
	const outer = ancestorsOf(path).at(-1);
	const folder = outer === undefined ? root : folderAt(root, outer);
	if (!folder || childNamed(folder, name)) return false;
	folder.children.push({ kind: "file", name, path, index, selectable: hasCode });
	return true;
}

/** 경로들의 트리. 적힌 차례를 지키고, 겹치면 먼저 나온 것이 남는다. */
export function buildTree(entries: readonly TreeEntry[]): BuiltTree {
	const root: OpenFolder = { kind: "folder", name: "", path: "", children: [] };
	const rejected = entries.flatMap((entry, index) => (place(root, entry, index) ? [] : [index]));
	return { nodes: root.children, rejected };
}

/** 트리의 모든 파일, 보이는 차례대로. */
export const filesOf = (nodes: readonly TreeNode[]): TreeFile[] =>
	nodes.flatMap((node) => (node.kind === "file" ? [node] : filesOf(node.children)));
