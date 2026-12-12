import type { Entry, Folder, MediaDetail, Schema } from "../../../data/types.ts";
import { countByCollection } from "../../../fixtures/query.ts";

// 사이드바와 경로 표시가 쓰는 폴더 트리 계산. 폴더는 두 단계(맨 위 폴더 · 그 안의 폴더)까지 보인다.

type CollectionIcon = "document" | "tag" | "person";

const ICONS: Record<string, CollectionIcon> = { tags: "tag", people: "person" };

/** 사이드바의 폴더 줄(맨 위 폴더는 깊이 1, 그 안의 폴더는 2). */
interface FrameFolder {
	id: string;
	name: string;
	depth: 1 | 2;
	count: number;
}

/** 주어진 폴더 목록을 깊이 1–2 사이드바 차례로 펼친다. */
export function buildFolderTree(folders: readonly Folder[], count: (id: string) => number): FrameFolder[] {
	return folders
		.filter((folder) => folder.parent_id === null)
		.flatMap((top) => [
			{ id: top.id, name: top.name, depth: 1 as const, count: count(top.id) },
			...folders
				.filter((child) => child.parent_id === top.id)
				.map((child) => ({ id: child.id, name: child.name, depth: 2 as const, count: count(child.id) })),
		]);
}

/** 컬렉션이 지닌 폴더를 사이드바 차례로. 수는 그 폴더에 바로 든 글이다. */
function folderItems(source: { entries: readonly Entry[]; folders: readonly Folder[] }, collection: string) {
	return buildFolderTree(
		source.folders.filter((folder) => folder.scope === collection),
		(id) => source.entries.filter((entry) => entry.folder_id === id).length,
	);
}

/** 사이드바의 컬렉션 줄: 스키마의 차례, 보이는 이름(없으면 이름), 아이콘, 글 수, 폴더. */
export function collectionRows(source: { schema: Schema; entries: readonly Entry[]; folders: readonly Folder[] }) {
	const counts = countByCollection(source.entries);
	return Object.entries(source.schema.collections).map(([name, collection]) => ({
		name,
		label: collection.label ?? name,
		icon: ICONS[name] ?? ("document" as const),
		count: counts[name] ?? 0,
		folders: folderItems(source, name),
	}));
}

/** 미디어 폴더를 사이드바 차례(깊이 1–2)로. 수는 그 폴더에 바로 든 파일이다. */
export function mediaFolderItems(source: { folders: readonly Folder[]; media: readonly MediaDetail[] }): FrameFolder[] {
	return buildFolderTree(
		source.folders.filter((folder) => folder.scope === "media"),
		(id) => source.media.filter((file) => file.folder_id === id).length,
	);
}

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
