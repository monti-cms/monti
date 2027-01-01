// 인박스에서 올린 파일을 모으는 미디어 폴더.

const DEFAULT_FOLDER = "inbox";

/** `mediaFolder` 옵션을 다듬는다. 생략하면 `"inbox"`이고, 빈 이름은 받지 않는다. */
export function normalizeMediaFolder(name: string | undefined): string {
	const trimmed = (name ?? DEFAULT_FOLDER).trim();
	if (trimmed === "") throw new Error("mediaFolder에는 빈 이름을 쓸 수 없다");
	return trimmed;
}

interface Folder {
	id: string;
	name: string;
	parent_id: string | null;
}

/** 최상위 폴더 가운데 이름이 같은 것. 없으면 대소문자만 다른 것을 써서 비슷한 폴더가 둘이 되지 않게 한다. */
export function findRootFolderByName<T extends Folder>(folders: readonly T[], name: string): T | undefined {
	const roots = folders.filter((folder) => folder.parent_id === null);
	return (
		roots.find((folder) => folder.name === name) ??
		roots.find((folder) => folder.name.toLowerCase() === name.toLowerCase())
	);
}
