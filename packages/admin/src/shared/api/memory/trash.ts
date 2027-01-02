import type { CoreTrashItem as TrashItem } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { representativeTextValue } from "../../lib/entry-title.ts";
import { found, type Handlers } from "./store.ts";

// `trash`의 메모리 작업. 휴지통으로 옮긴 항목의 원래 모습은 `trashed*`에 두어 복원할 때 돌려 놓는다. 폴더는 안의 항목을
// 함께 데려가고 휴지통에는 폴더 한 줄만 남긴다: 자기 줄이 없는 `trashed*` 항목이 상위 폴더와 함께 들어간 것이다.
// core와 다른 점은 `memory-client.ts` 머리말에 모아 적는다.

/** 폴더 · 글 · 파일 한 벌. 지금 있는 것이거나 휴지통에 있는 것이다. */
type Shelf = Pick<Fixtures, "folders" | "entries" | "media">;

/** `shelf`에서 폴더 `rootId`와 그 아래의 모든 하위 폴더 · 글 · 파일의 id. */
function treeIds(shelf: Shelf, rootId: string): Set<string> {
	const folders = new Set([rootId]);
	for (let size = 0; size !== folders.size; ) {
		size = folders.size;
		for (const folder of shelf.folders) {
			if (folder.parent_id !== null && folders.has(folder.parent_id)) folders.add(folder.id);
		}
	}
	const inside = [...shelf.entries, ...shelf.media].filter(
		(item) => item.folder_id !== null && folders.has(item.folder_id),
	);
	return new Set([...folders, ...inside.map((item) => item.id)]);
}

/** 휴지통 줄 `items`와, 그 폴더들과 함께 들어간 항목의 id. 먼저 따로 버려 자기 줄이 있는 것은 넣지 않는다. */
function withTogether(state: Fixtures, items: readonly TrashItem[]): Set<string> {
	const own = new Set(state.trash.map((item) => item.id));
	const hidden = <T extends { id: string }>(list: readonly T[]) => list.filter((item) => !own.has(item.id));
	const shelf = {
		folders: hidden(state.trashedFolders),
		entries: hidden(state.trashedEntries),
		media: hidden(state.trashedMedia),
	};
	return new Set(items.flatMap((item) => (item.kind === "folder" ? [...treeIds(shelf, item.id)] : [item.id])));
}

/** 컬렉션 스키마의 대표 `text` 필드(`title` → `name` → 첫 `text` 필드)의 비어 있지 않은 값, 없으면 `slug`. */
function entryTrashName(schema: Fixtures["schema"], entry: Fixtures["entries"][number]): string | null {
	const text = representativeTextValue(entry.fields, schema.collections[entry.collection]?.fields);
	return text !== "" ? text : entry.slug;
}

/** 지금 있는 항목 `id`로 휴지통 줄 하나를 만든다. 없으면 `NOT_FOUND`. */
function activeItem(state: Fixtures, id: string, trashed_at: Date): TrashItem {
	const entry = state.entries.find((candidate) => candidate.id === id);
	if (entry !== undefined) {
		return { kind: "entry", id, scope: entry.collection, name: entryTrashName(state.schema, entry), trashed_at };
	}
	const file = state.media.find((candidate) => candidate.id === id);
	if (file !== undefined) {
		return {
			kind: "media",
			id,
			scope: "media",
			name: file.filename,
			mime_type: file.mime_type,
			url: file.url,
			trashed_at,
		};
	}
	const folder = found(state.folders, id, "항목");
	return { kind: "folder", id, scope: folder.scope, name: folder.name, trashed_at };
}

/** `items`를 `ids`에 든 것과 나머지로 나눈다. */
function split<T extends { id: string }>(items: readonly T[], ids: ReadonlySet<string>): { picked: T[]; rest: T[] } {
	return { picked: items.filter((item) => ids.has(item.id)), rest: items.filter((item) => !ids.has(item.id)) };
}

/** 휴지통에서 `items`와 함께 들어간 것을 뺀 픽스처. `restore`면 원래 자리로 돌려 놓고, 글은 발행하지 않은 초안으로 되살린다. */
function takenOut(state: Fixtures, items: readonly TrashItem[], restore: boolean): Fixtures {
	const ids = withTogether(state, items);
	const entries = split(state.trashedEntries, ids);
	const media = split(state.trashedMedia, ids);
	const folders = split(state.trashedFolders, ids);
	const next = {
		...state,
		trash: split(state.trash, ids).rest,
		trashedEntries: entries.rest,
		trashedMedia: media.rest,
		trashedFolders: folders.rest,
	};
	const snapshotIds = new Set(entries.picked.map((entry) => entry.id));
	const translations = { ...next.translations };
	for (const id of snapshotIds) {
		if (!restore) delete translations[id];
		else if (translations[id])
			translations[id] = Object.fromEntries(
				Object.entries(translations[id]).map(([locale, copy]) => [locale, { ...copy, published_version: null }]),
			);
	}
	const publishedSnapshots = Object.fromEntries(
		Object.entries(next.publishedSnapshots).filter(([key]) => !snapshotIds.has(key.split(":")[0])),
	);
	const cleared = { ...next, translations, publishedSnapshots };
	if (!restore) return cleared;
	const drafts = entries.picked.map((entry) => ({
		...entry,
		published_at: null,
		published_updated_at: null,
		published_version: null,
		locales: Object.fromEntries(Object.keys(entry.locales).map((code) => [code, "draft" as const])),
	}));
	return {
		...cleared,
		entries: [...drafts, ...state.entries],
		media: [...media.picked, ...state.media],
		folders: [...folders.picked, ...state.folders],
	};
}

const refOf = ({ kind, id }: TrashItem) => ({ kind, id });

export const trash: Handlers<"trash"> = {
	move: (state, input) => {
		const item = activeItem(state, input.id, new Date());
		const ids = item.kind === "folder" ? treeIds(state, item.id) : new Set([item.id]);
		const entries = split(state.entries, ids);
		const media = split(state.media, ids);
		const folders = split(state.folders, ids);
		const next = {
			...state,
			entries: entries.rest,
			media: media.rest,
			folders: folders.rest,
			trash: [item, ...state.trash],
			trashedEntries: [...entries.picked, ...state.trashedEntries],
			trashedMedia: [...media.picked, ...state.trashedMedia],
			trashedFolders: [...folders.picked, ...state.trashedFolders],
		};
		return { out: refOf(item), next };
	},
	list: (state) => ({ out: state.trash }),
	get: (state, input) => ({ out: found(state.trash, input.id, "휴지통 항목") }),
	restore: (state, input) => {
		const item = found(state.trash, input.id, "휴지통 항목");
		return { out: refOf(item), next: takenOut(state, [item], true) };
	},
	delete: (state, input) => {
		if ("id" in input) {
			const item = found(state.trash, input.id, "휴지통 항목");
			return { out: refOf(item), next: takenOut(state, [item], false) };
		}
		if ("ids" in input) {
			const picked = [...new Set(input.ids)].map((id) => found(state.trash, id, "휴지통 항목"));
			return { out: picked.map(refOf), next: takenOut(state, picked, false) };
		}
		const picked = state.trash.filter((item) => {
			if ("before" in input) return item.trashed_at < new Date(input.before);
			return true;
		});
		return { out: picked.map(refOf), next: takenOut(state, picked, false) };
	},
};
