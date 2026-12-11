import type { Doc, Entry, Folder, PublicationState } from "../data/types.ts";

// 데모용 간단한 도우미: 몇 가지로 거르고, 찾고, 정렬하고, 한 페이지를 자르고, 센다. 서버 질의를 흉내 내지 않는다
// (core `entries.list`의 publication · locale · folder_id · search · search_in · where · sort · order · limit · offset 자리).

export interface EntryFilter {
	collection?: string;
	/** 발행 상태 가운데 하나(`locale`이 있으면 그 언어의, 없으면 원문 언어의). */
	status?: PublicationState;
	/** 이 언어가 있는 글만. */
	locale?: string;
	/** 폴더 id. `null`은 폴더 밖(맨 위). */
	folder?: string | null;
	/** 이 폴더들 가운데 하나에 든 글(폴더와 그 하위를 찾을 때). */
	folders?: ReadonlySet<string>;
	/** 찾는 말(대소문자 무시). */
	q?: string;
	/** 찾을 곳. 없으면 제목 · 주소 · 글자 필드 · 본문 전부. */
	in?: "title" | "slug" | "body";
	/** 관계 필드가 이 글을 가리키는 글만(필드 이름 → 글 id). */
	rel?: Readonly<Record<string, string>>;
	/** 이때 뒤에 고친 글만(`updated_at`). */
	from?: Date;
}

/** 글의 제목: `fields.title`, 없으면 `fields.name`. 비었으면 빈 말이다(화면이 "제목 없음"을 적는다). */
export const titleOf = (entry: Entry) => String(entry.fields.title ?? entry.fields.name ?? "");

/** 본문의 글자(찾기용). */
function docText(doc: Doc | undefined): string {
	if (!doc) return "";
	const parts: string[] = [];
	const walk = (value: unknown) => {
		if (Array.isArray(value)) for (const each of value) walk(each);
		else if (value && typeof value === "object") {
			const node = value as { text?: unknown };
			if (typeof node.text === "string") parts.push(node.text);
			for (const child of Object.values(value)) if (typeof child === "object") walk(child);
		}
	};
	walk(doc.blocks);
	return parts.join(" ");
}

function searchable(entry: Entry, place: EntryFilter["in"]): string {
	if (place === "title") return titleOf(entry);
	if (place === "slug") return entry.slug ?? "";
	if (place === "body") return docText(entry.body);
	const words = Object.values(entry.fields).filter((value) => typeof value === "string");
	return [entry.slug ?? "", ...words, docText(entry.body)].join(" ");
}

const points = (value: unknown, id: string) => value === id || (Array.isArray(value) && value.includes(id));

/** 조건에 모두 맞는 글. 순서는 그대로. */
export function filterEntries(entries: readonly Entry[], filter: EntryFilter): Entry[] {
	const q = filter.q?.trim().toLowerCase();
	return entries.filter(
		(entry) =>
			(filter.collection === undefined || entry.collection === filter.collection) &&
			(filter.status === undefined || entry.locales[filter.locale ?? entry.source_locale] === filter.status) &&
			(filter.locale === undefined || Object.hasOwn(entry.locales, filter.locale)) &&
			(filter.folder === undefined || entry.folder_id === filter.folder) &&
			(filter.folders === undefined || (entry.folder_id !== null && filter.folders.has(entry.folder_id))) &&
			(filter.from === undefined || entry.updated_at >= filter.from) &&
			Object.entries(filter.rel ?? {}).every(([field, id]) => points(entry.fields[field], id)) &&
			(q === undefined || q === "" || searchable(entry, filter.in).toLowerCase().includes(q)),
	);
}

/** 폴더와 그 아래 모든 폴더의 id. */
export function folderSubtree(folders: readonly Folder[], id: string): Set<string> {
	const found = new Set([id]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const folder of folders)
			if (folder.parent_id !== null && found.has(folder.parent_id) && !found.has(folder.id)) {
				found.add(folder.id);
				grew = true;
			}
	}
	return found;
}

/** 폴더에서 맨 위까지의 길(맨 위 폴더가 먼저, 자기 자신이 마지막). */
export function folderPath(folders: readonly Folder[], id: string): Folder[] {
	const path: Folder[] = [];
	let current = folders.find((folder) => folder.id === id);
	while (current && path.length < 64) {
		path.unshift(current);
		const parent = current.parent_id;
		current = parent === null ? undefined : folders.find((folder) => folder.id === parent);
	}
	return path;
}

/** 폴더 트리를 편 줄들: 이름순, 깊이 우선, 맨 위 폴더의 깊이는 1. */
export function folderTree(folders: readonly Folder[], language = "ko"): { id: string; name: string; depth: number }[] {
	const rows: { id: string; name: string; depth: number }[] = [];
	const walk = (parent: string | null, depth: number) => {
		for (const folder of folders
			.filter((each) => each.parent_id === parent)
			.sort((a, b) => a.name.localeCompare(b.name, language))) {
			rows.push({ id: folder.id, name: folder.name, depth });
			walk(folder.id, depth + 1);
		}
	};
	walk(null, 1);
	return rows;
}

type SortKey = "title" | "slug" | "updated_at" | "published_at" | "created_at";

/** 정렬한 새 목록. 값이 없는 글(초안의 발행한 날, 주소 없는 글)은 방향과 상관없이 맨 뒤다. 제목은 관리자 화면 언어의 순서를 따른다. */
export function sortEntries(
	entries: readonly Entry[],
	sort: SortKey,
	order: "asc" | "desc",
	language: string,
): Entry[] {
	const collator = new Intl.Collator(language);
	const keyOf = (entry: Entry): string | number | null => {
		if (sort === "title") return titleOf(entry) || null;
		if (sort === "slug") return entry.slug;
		const date = entry[sort];
		return date === null ? null : date.getTime();
	};
	const sign = order === "asc" ? 1 : -1;
	return [...entries].sort((a, b) => {
		const left = keyOf(a);
		const right = keyOf(b);
		if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
		const compared =
			typeof left === "number" && typeof right === "number"
				? left - right
				: collator.compare(String(left), String(right));
		return sign * compared;
	});
}

/** `page`(1부터) 쪽의 항목과 전체 수. 범위 밖 쪽은 빈 항목이다. */
export function pageOf<T>(
	items: readonly T[],
	page: number,
	size: number,
): { items: T[]; total: number; pages: number } {
	const start = (Math.max(1, Math.floor(page)) - 1) * size;
	return {
		items: items.slice(start, start + size),
		total: items.length,
		pages: Math.max(1, Math.ceil(items.length / size)),
	};
}

/** 컬렉션마다 글 수(사이드바). */
export function countByCollection(entries: readonly Entry[]): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const entry of entries) counts[entry.collection] = (counts[entry.collection] ?? 0) + 1;
	return counts;
}
