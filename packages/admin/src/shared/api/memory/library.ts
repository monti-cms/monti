import type { Folder, MediaDetail, TrashItem } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { found, type Handlers, paged, replaced } from "./store.ts";

// `folders` · `media` · `trash`의 메모리 작업. 휴지통으로 옮긴 항목의 원래 모습은 `trashed*`에 두어 복원할 때 돌려 놓는다
// (화면이 쓰던 픽스처의 약속과 같다). 흉내 내지 않는 것: 폴더를 옮길 때 그 안의 항목을 함께 데려가는 core의 규칙,
// `media.list`의 `sort` · `order`(픽스처 차례 그대로), `media.update`의 새 `key`로 파일 형식 · 크기를 바꾸는 일.

export const folders: Handlers<"folders"> = {
	list: (state, input) => ({ out: state.folders.filter((folder) => folder.scope === input.scope) }),
	create: (state, input) => {
		const parentId = input.parent_id ?? null;
		const duplicate = state.folders.some(
			(item) => item.scope === input.scope && item.parent_id === parentId && item.name === input.name,
		);
		if (duplicate) throw new AdminClientError("CONFLICT", `같은 이름의 폴더가 이미 있다: ${input.name}`);
		const folder: Folder = {
			id: crypto.randomUUID(),
			scope: input.scope,
			name: input.name,
			parent_id: parentId,
			created_at: new Date(),
		};
		return { out: folder, next: { ...state, folders: [...state.folders, folder] } };
	},
	update: (state, input) => {
		const folder = found(state.folders, input.id, "폴더");
		const nextName = input.name ?? folder.name;
		const nextParent = input.parent_id === undefined ? folder.parent_id : input.parent_id;
		if (nextParent !== null) {
			const visited = new Set<string>([folder.id]);
			let cursor: string | null = nextParent;
			while (cursor !== null) {
				if (visited.has(cursor)) {
					throw new AdminClientError("BAD_REQUEST", "폴더를 자기 자신이나 하위 폴더로 옮길 수 없다");
				}
				visited.add(cursor);
				cursor = state.folders.find((item) => item.id === cursor)?.parent_id ?? null;
			}
		}
		const duplicate = state.folders.some(
			(item) =>
				item.id !== folder.id && item.scope === folder.scope && item.parent_id === nextParent && item.name === nextName,
		);
		if (duplicate) throw new AdminClientError("CONFLICT", `같은 이름의 폴더가 이미 있다: ${nextName}`);
		const next = { ...folder, name: nextName, parent_id: nextParent };
		return { out: next, next: { ...state, folders: replaced(state.folders, input.id, () => next) } };
	},
};

/** 파일 종류(`image` · `video` · `audio` · 그 밖은 `file`). */
function kindOf(mime: string): "image" | "video" | "audio" | "file" {
	const top = mime.split("/")[0];
	return top === "image" || top === "video" || top === "audio" ? top : "file";
}

/** 업로드 티켓으로 받은 파일 정보(키 → 형식 · 크기). `media.create`가 등록할 때 꺼내 쓴다. */
type Uploads = Map<string, { mime: string; size: number }>;

export function mediaHandlers(uploads: Uploads): Handlers<"media"> {
	return {
		startUpload: (_state, input) => {
			const key = crypto.randomUUID();
			uploads.set(key, { mime: input.mime_type, size: input.size });
			return { out: { key, url: `memory://upload/${key}`, headers: {} } };
		},
		create: (state, input) => {
			const upload = uploads.get(input.key);
			if (upload === undefined) throw new AdminClientError("BAD_REQUEST", "업로드 티켓으로 받은 키가 아니다");
			uploads.delete(input.key);
			const now = new Date();
			const file: MediaDetail = {
				id: crypto.randomUUID(),
				folder_id: input.folder_id ?? null,
				key: input.key,
				filename: input.filename ?? input.key,
				mime_type: upload.mime,
				size: upload.size,
				width: input.width ?? null,
				height: input.height ?? null,
				created_at: now,
				updated_at: now,
				url: `memory://media/${input.key}`,
				uses: [],
			};
			return { out: file, next: { ...state, media: [file, ...state.media] } };
		},
		list: (state, input) => {
			const search = input?.search?.toLowerCase();
			const filtered = state.media.filter(
				(file) =>
					(input?.folder_id === undefined || file.folder_id === input.folder_id) &&
					(input?.kind === undefined || kindOf(file.mime_type) === input.kind) &&
					(search === undefined || file.filename.toLowerCase().includes(search)),
			);
			const sort = input?.sort ?? "created_at";
			const dir = input?.order === "asc" ? 1 : -1;
			const items = [...filtered].sort((a, b) => {
				if (sort === "filename") return a.filename.localeCompare(b.filename, "ko") * dir;
				if (sort === "size") return (a.size - b.size) * dir;
				return (a.created_at.getTime() - b.created_at.getTime()) * dir;
			});
			return { out: paged(items, input) };
		},
		get: (state, input) => ({ out: found(state.media, input.id, "파일") }),
		update: (state, input) => {
			if ("ids" in input) {
				const moved = input.ids.map((id) => ({ ...found(state.media, id, "파일"), folder_id: input.folder_id }));
				const byId = new Map(moved.map((file) => [file.id, file]));
				return { out: moved, next: { ...state, media: state.media.map((file) => byId.get(file.id) ?? file) } };
			}
			const file = found(state.media, input.id, "파일");
			const upload = input.key !== undefined ? uploads.get(input.key) : undefined;
			if (input.key !== undefined && upload !== undefined) uploads.delete(input.key);
			const next = {
				...file,
				folder_id: input.folder_id === undefined ? file.folder_id : input.folder_id,
				key: input.key ?? file.key,
				filename: input.filename ?? file.filename,
				mime_type: upload?.mime ?? file.mime_type,
				size: upload?.size ?? file.size,
				url: upload ? `memory://media/${input.key}` : file.url,
				width: input.width === undefined ? file.width : input.width,
				height: input.height === undefined ? file.height : input.height,
				updated_at: new Date(),
			};
			return { out: next, next: { ...state, media: replaced(state.media, input.id, () => next) } };
		},
	};
}

/** 지금 자리에서 휴지통으로 옮긴 픽스처와 그 항목. */
function moved(state: Fixtures, id: string): { item: TrashItem; next: Fixtures } {
	const trashed_at = new Date();
	const entry = state.entries.find((candidate) => candidate.id === id);
	if (entry !== undefined) {
		const name = entry.slug;
		const rest = state.entries.filter((candidate) => candidate.id !== id);
		const item: TrashItem = { kind: "entry", id, name, trashed_at };
		return { item, next: { ...state, entries: rest, trashedEntries: [entry, ...state.trashedEntries] } };
	}
	const file = state.media.find((candidate) => candidate.id === id);
	if (file !== undefined) {
		const rest = state.media.filter((candidate) => candidate.id !== id);
		const item: TrashItem = { kind: "media", id, name: file.filename, trashed_at };
		return { item, next: { ...state, media: rest, trashedMedia: [file, ...state.trashedMedia] } };
	}
	const folder = found(state.folders, id, "항목");
	const rest = state.folders.filter((candidate) => candidate.id !== id);
	const item: TrashItem = { kind: "folder", id, name: folder.name, trashed_at };
	return { item, next: { ...state, folders: rest, trashedFolders: [folder, ...state.trashedFolders] } };
}

/** 휴지통에서 `ids`를 뺀 픽스처. `restore`면 원래 자리로 돌려 놓고, 글은 발행하지 않은 초안으로 되살린다. */
function takenOut(state: Fixtures, ids: ReadonlySet<string>, restore: boolean): Fixtures {
	const keep = <T extends { id: string }>(items: readonly T[]) => items.filter((item) => !ids.has(item.id));
	const back = <T extends { id: string }>(items: readonly T[]) =>
		restore ? items.filter((item) => ids.has(item.id)) : [];
	const drafts = back(state.trashedEntries).map((entry) => ({
		...entry,
		published_at: null,
		locales: Object.fromEntries(Object.keys(entry.locales).map((code) => [code, "draft" as const])),
	}));
	return {
		...state,
		trash: keep(state.trash),
		trashedEntries: keep(state.trashedEntries),
		trashedMedia: keep(state.trashedMedia),
		trashedFolders: keep(state.trashedFolders),
		entries: [...drafts, ...state.entries],
		media: [...back(state.trashedMedia), ...state.media],
		folders: [...back(state.trashedFolders), ...state.folders],
	};
}

const refOf = ({ kind, id }: TrashItem) => ({ kind, id });

export const trash: Handlers<"trash"> = {
	move: (state, input) => {
		const { item, next } = moved(state, input.id);
		return { out: refOf(item), next: { ...next, trash: [item, ...next.trash] } };
	},
	list: (state) => ({ out: state.trash }),
	get: (state, input) => ({ out: found(state.trash, input.id, "휴지통 항목") }),
	restore: (state, input) => {
		const item = found(state.trash, input.id, "휴지통 항목");
		return { out: refOf(item), next: takenOut(state, new Set([item.id]), true) };
	},
	delete: (state, input) => {
		if ("id" in input) {
			const item = found(state.trash, input.id, "휴지통 항목");
			return { out: refOf(item), next: takenOut(state, new Set([item.id]), false) };
		}
		const picked = state.trash.filter((item) => {
			if ("ids" in input) return input.ids.includes(item.id);
			if ("before" in input) return item.trashed_at < new Date(input.before);
			return true;
		});
		return { out: picked.map(refOf), next: takenOut(state, new Set(picked.map((item) => item.id)), false) };
	},
};
