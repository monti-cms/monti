import type { Doc } from "@monti-cms/core";
import type { Core, In, MediaItem, Template, TrashItem } from "../types.ts";
import type { FixtureContext } from "./context.ts";
import type { FixtureState, FolderRow } from "./state.ts";
import { checkSearch, contains, copyOf, fail, nextTime, paged, rejectStale, sortRows } from "./util.ts";

// 폴더 · 미디어 · 휴지통 · 템플릿의 fixture: core와 같은 입력·출력·실패.

function activeFolder(state: FixtureState, id: string): FolderRow {
	const folder = state.folders.get(id);
	if (folder === undefined || folder.trashed_at !== null) fail("NOT_FOUND", "이 `id`의 활성 폴더가 없다");
	return folder;
}

function rejectTakenName(
	state: FixtureState,
	folder: { id?: string; scope: string; name: string; parent_id: string | null },
) {
	for (const other of state.folders.values()) {
		if (other.id === folder.id || other.trashed_at !== null || other.scope !== folder.scope) continue;
		if (other.parent_id === folder.parent_id && other.name === folder.name)
			fail("CONFLICT", "같은 위치에 같은 이름의 폴더가 있다");
	}
}

const folderOut = ({ trashed_at: _t, trashed_with: _w, ...folder }: FolderRow) => copyOf(folder);

export function fixtureFolders({ state, now, newId }: FixtureContext): Core["folders"] {
	return {
		list: async (input) =>
			[...state.folders.values()].filter((f) => f.scope === input.scope && f.trashed_at === null).map(folderOut),
		create: async (input) => {
			if (input.scope !== "media" && !Object.hasOwn(state.schema.collections, input.scope)) {
				fail("BAD_REQUEST", `"${input.scope}" 범위의 컬렉션이나 미디어가 없다`);
			}
			const parent_id = input.parent_id ?? null;
			if (parent_id !== null && activeFolder(state, parent_id).scope !== input.scope) {
				fail("BAD_REQUEST", "부모 폴더가 같은 범위에 없다");
			}
			const folder: FolderRow = {
				id: newId(),
				scope: input.scope,
				name: input.name,
				parent_id,
				created_at: now(),
				trashed_at: null,
			};
			rejectTakenName(state, folder);
			state.folders.set(folder.id, folder);
			return folderOut(folder);
		},
		update: async (input) => {
			const folder = activeFolder(state, input.id);
			const parent_id = input.parent_id === undefined ? folder.parent_id : input.parent_id;
			for (let at = parent_id; at !== null; at = state.folders.get(at)?.parent_id ?? null) {
				if (at === folder.id) fail("BAD_REQUEST", "A folder cannot move under itself or its descendants");
			}
			if (parent_id !== null && activeFolder(state, parent_id).scope !== folder.scope)
				fail("BAD_REQUEST", "부모 폴더가 같은 범위에 없다");
			const next = { ...folder, name: input.name ?? folder.name, parent_id };
			rejectTakenName(state, next);
			Object.assign(folder, next);
			return folderOut(folder);
		},
	};
}

const MEDIA_KINDS = ["image", "video", "audio"];

const mediaOut = (row: FixtureState["media"] extends Map<string, infer M> ? M : never): MediaItem => {
	const { trashed_at: _t, trashed_with: _w, uses: _u, ...item } = row;
	return copyOf(item);
};

function activeMedia(state: FixtureState, id: string) {
	const row = state.media.get(id);
	if (row === undefined || row.trashed_at !== null) fail("NOT_FOUND", "미디어를 찾을 수 없다");
	return row;
}

function rejectMediaFolder(state: FixtureState, folderId: string | null | undefined) {
	if (folderId === null || folderId === undefined) return;
	const folder = state.folders.get(folderId);
	if (folder === undefined || folder.trashed_at !== null || folder.scope !== "media")
		fail("BAD_REQUEST", "미디어의 활성 폴더가 아니다");
}

export function fixtureMedia({ state, now, newId }: FixtureContext): Core["media"] {
	return {
		list: async (input = {}) => {
			checkSearch(input.search);
			const rows = [...state.media.values()].filter((row) => {
				if (row.trashed_at !== null) return false;
				if (input.folder_id !== undefined && row.folder_id !== input.folder_id) return false;
				if (input.search !== undefined && !contains(row.filename, input.search)) return false;
				const kind = row.mime_type.split("/")[0];
				if (input.kind === "file") return !MEDIA_KINDS.includes(kind);
				return input.kind === undefined || kind === input.kind;
			});
			const sort = input.sort ?? "created_at";
			const result = paged(
				sortRows(rows, (row) => row[sort], input.order),
				input,
			);
			return { items: result.items.map(mediaOut), total: result.total };
		},
		get: async (input) => {
			const row = activeMedia(state, input.id);
			return { ...mediaOut(row), uses: copyOf(row.uses) };
		},
		update: async (input) => {
			if ("ids" in input) {
				const rows = input.ids.map((id) => activeMedia(state, id));
				rejectMediaFolder(state, input.folder_id);
				for (const row of rows)
					Object.assign(row, { folder_id: input.folder_id, updated_at: nextTime(now(), row.updated_at) });
				return rows.map(mediaOut);
			}
			const row = activeMedia(state, input.id);
			rejectMediaFolder(state, input.folder_id);
			const file = input.key === undefined ? undefined : state.uploads.get(input.key);
			if (input.key !== undefined && file === undefined) fail("BAD_REQUEST", "발급받지 않은 업로드 키다");
			const { id: _id, ...changes } = input;
			Object.assign(row, Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)));
			if (file !== undefined) Object.assign(row, file, { url: `/fixture-media/${input.key}` });
			row.updated_at = nextTime(now(), row.updated_at);
			return mediaOut(row);
		},
		startUpload: async (input) => {
			const key = newId();
			state.uploads.set(key, { mime_type: input.mime_type, size: input.size });
			return { key, url: `/fixture-upload/${key}`, headers: { "content-type": input.mime_type } };
		},
		create: async (input) => {
			const file = state.uploads.get(input.key);
			if ([...state.media.values()].some((row) => row.key === input.key)) fail("CONFLICT", "이미 등록된 키다");
			if (file === undefined) fail("BAD_REQUEST", "발급받지 않은 업로드 키다");
			rejectMediaFolder(state, input.folder_id);
			const time = now();
			const row = {
				id: newId(),
				folder_id: input.folder_id ?? null,
				key: input.key,
				filename: input.filename ?? input.key,
				...file,
				width: input.width ?? null,
				height: input.height ?? null,
				created_at: time,
				updated_at: time,
				url: `/fixture-media/${input.key}`,
				uses: [],
				trashed_at: null,
			};
			state.media.set(row.id, row);
			return mediaOut(row);
		},
	};
}

/** 휴지통에 갈 수 있는 것 하나: 종류와 이름, 상태 행. */
function itemOf(state: FixtureState, id: string) {
	const entry = state.entries.get(id);
	if (entry !== undefined) {
		return { kind: "entry" as const, row: entry, name: entry.locales.get(entry.source_locale)?.draft.slug ?? null };
	}
	const folder = state.folders.get(id);
	if (folder !== undefined) return { kind: "folder" as const, row: folder, name: folder.name };
	const media = state.media.get(id);
	if (media !== undefined) return { kind: "media" as const, row: media, name: media.filename };
	fail("NOT_FOUND", "이 `id`의 글·폴더·미디어가 없다");
}

/** 폴더 `id`와 그 아래 폴더들. */
function treeOf(state: FixtureState, id: string): Set<string> {
	const tree = new Set([id]);
	for (let grew = true; grew; ) {
		grew = false;
		for (const folder of state.folders.values()) {
			if (folder.parent_id !== null && tree.has(folder.parent_id) && !tree.has(folder.id)) {
				tree.add(folder.id);
				grew = true;
			}
		}
	}
	return tree;
}

/** 폴더와 함께 움직이는 것들: 아래 폴더, 그 안의 글(같은 컬렉션)과 미디어. */
function contentsOf(state: FixtureState, folder: FolderRow) {
	const tree = treeOf(state, folder.id);
	const inTree = (folderId: string | null) => folderId !== null && tree.has(folderId);
	return [
		...[...state.folders.values()].filter((row) => row.id !== folder.id && tree.has(row.id)),
		...[...state.entries.values()].filter((row) => inTree(row.folder_id)),
		...[...state.media.values()].filter((row) => inTree(row.folder_id)),
	];
}

function trashItemOf(state: FixtureState, id: string): TrashItem {
	const item = itemOf(state, id);
	if (item.row.trashed_at === null || item.row.trashed_with !== undefined) fail("NOT_FOUND", "휴지통에 없다");
	return { kind: item.kind, id, name: item.name, trashed_at: new Date(item.row.trashed_at) };
}

function removeFromState(state: FixtureState, id: string) {
	state.entries.delete(id);
	state.folders.delete(id);
	state.media.delete(id);
	for (const key of state.seen.keys()) if (key.startsWith(`${id}:`)) state.seen.delete(key);
}

export function fixtureTrash({ state, now }: FixtureContext): Core["trash"] {
	const listed = () =>
		[...state.entries.values(), ...state.folders.values(), ...state.media.values()]
			.filter((row) => row.trashed_at !== null && row.trashed_with === undefined)
			.map((row) => trashItemOf(state, row.id));
	const remove = (id: string) => {
		const item = itemOf(state, id);
		if (item.kind === "folder")
			for (const row of contentsOf(state, item.row)) if (row.trashed_with === id) removeFromState(state, row.id);
		removeFromState(state, id);
	};
	return {
		list: async () => sortRows(listed(), (item) => item.trashed_at),
		get: async (input) => trashItemOf(state, input.id),
		move: async (input) => {
			const item = itemOf(state, input.id);
			if (item.row.trashed_at !== null) fail("NOT_FOUND", "활성 항목이 아니다");
			const time = now();
			item.row.trashed_at = time;
			if (item.kind === "folder") {
				for (const row of contentsOf(state, item.row)) {
					if (row.trashed_at === null) Object.assign(row, { trashed_at: time, trashed_with: item.row.id });
				}
			}
			return { kind: item.kind, id: input.id };
		},
		restore: async (input) => {
			const item = trashItemOf(state, input.id);
			const row = itemOf(state, input.id).row;
			row.trashed_at = null;
			for (const other of [...state.entries.values(), ...state.folders.values(), ...state.media.values()]) {
				if (other.trashed_with === input.id) Object.assign(other, { trashed_at: null, trashed_with: undefined });
			}
			return { kind: item.kind, id: item.id };
		},
		delete: async (input) => {
			const targets =
				"id" in input
					? [trashItemOf(state, input.id)]
					: "ids" in input
						? input.ids.map((id) => trashItemOf(state, id))
						: listed().filter((item) => "all" in input || item.trashed_at.getTime() < new Date(input.before).getTime());
			for (const item of targets) remove(item.id);
			const refs = targets.map(({ kind, id }) => ({ kind, id }));
			return "id" in input ? refs[0] : refs;
		},
	};
}

function activeTemplate(state: FixtureState, id: string): Template {
	const template = state.templates.get(id);
	if (template === undefined) fail("NOT_FOUND", "템플릿을 찾을 수 없다");
	return template;
}

export function fixtureTemplates({ state, now, newId }: FixtureContext): Core["templates"] {
	return {
		list: async (input = {}) =>
			[...state.templates.values()]
				.filter((t) => input.collection === undefined || t.collection === input.collection)
				.map(copyOf),
		get: async (input) => copyOf(activeTemplate(state, input.id)),
		create: async (input: In<"templates", "create">) => {
			if (!Object.hasOwn(state.schema.collections, input.collection))
				fail("BAD_REQUEST", `컬렉션이 없다: ${input.collection}`);
			const time = now();
			const template = {
				id: newId(),
				collection: input.collection,
				name: input.name,
				content: copyOf(input.content as Doc),
				created_at: time,
				updated_at: time,
			};
			state.templates.set(template.id, template);
			return copyOf(template);
		},
		update: async (input) => {
			const template = activeTemplate(state, input.id);
			rejectStale(input.expected_updated_at, template.updated_at);
			if (input.name !== undefined) template.name = input.name;
			if (input.content !== undefined) template.content = copyOf(input.content as Doc);
			template.updated_at = nextTime(now(), template.updated_at);
			return copyOf(template);
		},
		delete: async (input) => {
			activeTemplate(state, input.id);
			state.templates.delete(input.id);
		},
	};
}
