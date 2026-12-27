import type { CoreFolder as Folder, CoreMediaDetail as MediaDetail, MediaListInput } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { byId, found, type Handlers, paged, rejectFolder, replaced } from "./store.ts";

// `folders` · `media`의 메모리 작업. core와 다른 점은 `memory-client.ts` 머리말에 모아 적는다.

export const folders: Handlers<"folders"> = {
	list: (state, input) => ({ out: state.folders.filter((folder) => folder.scope === input.scope) }),
	create: (state, input) => {
		const parentId = input.parent_id ?? null;
		if (input.scope !== "media" && !Object.hasOwn(state.schema.collections, input.scope)) {
			throw new AdminClientError("BAD_REQUEST", `"${input.scope}" 범위의 컬렉션이나 미디어가 없다`);
		}
		rejectFolder(state, parentId, input.scope);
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
		rejectFolder(state, input.parent_id, folder.scope);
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

/** 활성 파일과 휴지통 파일 가운데 이미 쓰는 `key`면 `CONFLICT`, 티켓으로 받은 키가 아니면 `BAD_REQUEST`. */
function uploadOf(state: Fixtures, uploads: Uploads, key: string) {
	if ([...state.media, ...state.trashedMedia].some((file) => file.key === key)) {
		throw new AdminClientError("CONFLICT", "이미 등록된 파일 키다");
	}
	const upload = uploads.get(key);
	if (upload === undefined) throw new AdminClientError("BAD_REQUEST", "업로드 티켓으로 받은 키가 아니다");
	return { key, mime_type: upload.mime, size: upload.size, url: `memory://media/${key}` };
}

/** `media.list`의 정렬 하나: 기본은 올린 시각이고, 값이 같으면 `id` 순이다. */
function compareMedia(sort: MediaListInput["sort"], order: MediaListInput["order"]) {
	const dir = order === "asc" ? 1 : -1;
	return (a: MediaDetail, b: MediaDetail): number => {
		let diff: number;
		if (sort === "filename") diff = a.filename.localeCompare(b.filename, "ko");
		else if (sort === "size") diff = a.size - b.size;
		else diff = a[sort ?? "created_at"].getTime() - b[sort ?? "created_at"].getTime();
		return diff * dir || byId(a, b);
	};
}

/** `change`에 지금과 다른 값이 있으면 그 값으로 바꾸고 고친 시각을 옮긴다. 없으면 파일을 그대로 돌려준다. */
function changed(file: MediaDetail, change: Partial<MediaDetail>): MediaDetail {
	const differs = Object.entries(change).some(
		([key, value]) => value !== undefined && value !== file[key as keyof MediaDetail],
	);
	if (!differs) return file;
	const given = Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined));
	return { ...file, ...given, updated_at: new Date() };
}

export function mediaHandlers(uploads: Uploads): Handlers<"media"> {
	return {
		startUpload: (_state, input) => {
			// Next.js의 전역 타입이 `randomUUID()`의 반환 타입을 `string`으로 넓히므로 core의 티켓 키 모양으로 되돌린다.
			const key = crypto.randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
			uploads.set(key, { mime: input.mime_type, size: input.size });
			return { out: { key, url: `memory://upload/${key}`, headers: {} } };
		},
		create: (state, input) => {
			const upload = uploadOf(state, uploads, input.key);
			rejectFolder(state, input.folder_id, "media");
			const now = new Date();
			const file: MediaDetail = {
				id: crypto.randomUUID(),
				folder_id: input.folder_id ?? null,
				filename: input.filename ?? input.key,
				...upload,
				width: input.width ?? null,
				height: input.height ?? null,
				created_at: now,
				updated_at: now,
				uses: [],
			};
			return {
				out: file,
				next: { ...state, media: [file, ...state.media] },
				commit: () => {
					uploads.delete(input.key);
				},
			};
		},
		list: (state, input) => {
			const search = input?.search?.toLowerCase();
			const filtered = state.media.filter(
				(file) =>
					(input?.folder_id === undefined || file.folder_id === input.folder_id) &&
					(input?.kind === undefined || kindOf(file.mime_type) === input.kind) &&
					(search === undefined || file.filename.toLowerCase().includes(search)),
			);
			return { out: paged([...filtered].sort(compareMedia(input?.sort, input?.order)), input) };
		},
		get: (state, input) => ({ out: found(state.media, input.id, "파일") }),
		update: (state, input) => {
			if ("ids" in input) {
				const { ids, folder_id } = input;
				rejectFolder(state, folder_id, "media");
				const moved = ids.map((id) => changed(found(state.media, id, "파일"), { folder_id }));
				const byId = new Map(moved.map((file) => [file.id, file]));
				return { out: moved, next: { ...state, media: state.media.map((file) => byId.get(file.id) ?? file) } };
			}
			const file = found(state.media, input.id, "파일");
			const { folder_id, filename, width, height, key = file.key } = input;
			rejectFolder(state, folder_id, "media");
			const upload = key === file.key ? {} : uploadOf(state, uploads, key);
			const next = changed(file, { folder_id, filename, width, height, ...upload });
			return {
				out: next,
				next: { ...state, media: replaced(state.media, input.id, () => next) },
				commit: () => {
					if (key !== file.key) uploads.delete(key);
				},
			};
		},
	};
}
