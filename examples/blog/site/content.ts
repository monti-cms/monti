import { isDraftPreview } from "@monti-cms/admin/next";
import type { Block, Doc, Entry, MediaItem } from "@monti-cms/core";
import { cache } from "react";
import { monti } from "@/lib/monti";
import config from "@/monti.config";
import { locales, pathIn } from "./locales";

// 페이지가 Monti에서 읽는 것. 관리자가 초안 미리보기를 켰을 때만 작업본을, 그 밖에는 발행본을 읽는다.

export type Collection = "post" | "memo" | "category";

/** 컬렉션마다 글의 주소가 시작하는 곳. */
const FOLDERS: Record<Collection, string> = { post: "/posts", memo: "/notes", category: "/categories" };

/** 슬러그에 쓸 수 있는 글자. */
const SLUG = /^[a-z0-9-]+$/;

/** 한 번에 읽는 목록의 크기(core의 상한). */
const PAGE_SIZE = 200;

/** 이 요청에 작업본을 보여도 되는지. */
const isDraft = cache(() => isDraftPreview(monti));

/** `read`의 결과. 찾는 것이 없으면(`NOT_FOUND`) `null`이고, 다른 오류는 그대로 던진다. */
async function orNull<T>(read: Promise<T>): Promise<T | null> {
	try {
		return await read;
	} catch (error) {
		if (Object(error).code === "NOT_FOUND") return null;
		throw error;
	}
}

/** 글의 주소. 슬러그를 아직 정하지 않은 초안은 주소가 없다. */
export function entryPath(entry: Entry): string | null {
	const folder = FOLDERS[entry.collection as Collection];
	return entry.slug === null ? null : pathIn(entry.locale, `${folder}/${entry.slug}`);
}

/** 글자 필드의 값. 비었으면 `undefined`다. */
export function textOf(entry: Entry, field: string): string | undefined {
	const value = entry.fields[field];
	return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/**
 * 주소가 가리키는 글. 페이지와 그 메타데이터가 함께 부르므로 요청마다 한 번만 읽는다. 슬러그 모양이 아닌 주소(`/posts/%00` 등)는
 * PostgreSQL이 받지 못하는 글자일 수 있어, 묻지 않고 없는 글로 본다.
 */
export const entryAt = cache(async (collection: Collection, slug: string, locale: string) =>
	SLUG.test(slug) ? orNull(monti.entries.get({ collection, slug, locale, draft: await isDraft() })) : null,
);

/** 글이 있는 언어마다의 주소. 언어마다 슬러그가 다를 수 있어 하나씩 읽는다. */
export const entryPaths = cache(async (entry: Entry): Promise<Record<string, string>> => {
	const draft = await isDraft();
	const others = locales.filter((locale) => locale !== entry.locale && Object.hasOwn(entry.locales, locale));
	const copies = await Promise.all(others.map((locale) => orNull(monti.entries.get({ id: entry.id, locale, draft }))));
	const pairs = [entry, ...copies].flatMap((copy) => {
		const path = copy && entryPath(copy);
		return copy && path ? [[copy.locale, path]] : [];
	});
	return Object.fromEntries(pairs);
});

/** 글의 카테고리. 이 언어에 없으면 원문 언어의 것이다. */
export async function categoryOf(entry: Entry): Promise<Entry | null> {
	const id = entry.fields.category;
	if (typeof id !== "string") return null;
	const draft = await isDraft();
	const translated = await orNull(monti.entries.get({ id, locale: entry.locale, draft }));
	return translated ?? orNull(monti.entries.get({ id, draft }));
}

/** 어떤 언어의 가장 새로운 글 `limit`개. */
export async function latestPosts(locale: string, limit: number): Promise<Entry[]> {
	const query = { collection: "post", locale, sort: "published_at", limit, draft: await isDraft() };
	return (await monti.entries.list(query)).items;
}

/** 어떤 언어의 모든 글을 새로운 것부터. `category`를 주면 그 카테고리의 글만이다. */
export async function allPosts(locale: string, category?: Entry): Promise<Entry[]> {
	const relation = category && { field: "category", id: category.id };
	const query = {
		collection: "post",
		locale,
		relation,
		sort: "published_at",
		limit: PAGE_SIZE,
		draft: await isDraft(),
	};
	const posts: Entry[] = [];
	for (;;) {
		const { items, total } = await monti.entries.list({ ...query, offset: posts.length });
		posts.push(...items);
		if (items.length === 0 || posts.length >= total) return posts;
	}
}

/** 본문의 블록이 가리키는 미디어의 `id`들. */
function mediaIdsIn(blocks: Block[]): string[] {
	return blocks.flatMap(({ attrs, children }) => [
		...(typeof attrs?.mediaId === "string" ? [attrs.mediaId] : []),
		...mediaIdsIn(children ?? []),
	]);
}

/** 미디어 하나. 지웠거나 저장소 없이 도는 사이트(`MONTI_STORAGE=off`)면 `null`이다. */
export async function mediaOf(id: unknown): Promise<MediaItem | null> {
	return config.storage === undefined || typeof id !== "string" ? null : orNull(monti.media.get({ id }));
}

/** 본문이 쓰는 미디어들. */
export async function mediaIn(doc: Doc): Promise<MediaItem[]> {
	const found = await Promise.all([...new Set(mediaIdsIn(doc.blocks))].map(mediaOf));
	return found.filter((item) => item !== null);
}
