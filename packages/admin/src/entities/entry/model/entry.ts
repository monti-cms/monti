import type { Entry, PublicationState, Schema, Template } from "../../../data/types.ts";

// 글 한 편을 다루는 순수 함수. 데이터 묶음은 필요한 부분(`schema` · `entries` · `templates`)만 받는다:
// 픽스처 한 벌을 그대로 넘겨도 되고, 쿼리로 받은 값을 모아 넘겨도 된다.

/** 새 글의 편집 주소에 쓰는 id(`#/c/posts/new`). 저장하기 전의 글이다. */
export const NEW_ENTRY = "new";

/** 글의 보이는 제목: `title`, 없으면 `name`. 빈 글자면 빈 글자. */
export const titleOf = (entry: Entry): string => String(entry.fields.title ?? entry.fields.name ?? "");

/** 원문 언어의 발행 상태. */
export const statusOf = (entry: Entry): PublicationState => entry.locales[entry.source_locale] ?? "draft";

/** 글 한 편이 어느 언어라도 `published` 또는 `changed` 상태인지 판정한다(`TRH-RST-1`). */
export function entryHasPublished(entry: Entry): boolean {
	return Object.values(entry.locales).some((state) => state === "published" || state === "changed");
}

/** 컬렉션의 제목 필드 키(`title`이 있으면 `title`, 아니면 `name`, 둘 다 없으면 `title`). */
export function titleFieldKey(source: { schema: Schema }, collection: string): string {
	const fields = source.schema.collections[collection]?.fields ?? {};
	if ("title" in fields) return "title";
	if ("name" in fields) return "name";
	return "title";
}

/** 발행 전 검증: 제목(이름)이 비었거나 같은 컬렉션 안에서 주소가 겹치면 원인을 돌려준다. */
export function validateEntryForPublish(source: { entries: readonly Entry[] }, entry: Entry): "title" | "slug" | null {
	if (titleOf(entry).trim() === "") return "title";
	if (entry.slug) {
		const dup = source.entries.some(
			(item) => item.collection === entry.collection && item.id !== entry.id && item.slug === entry.slug,
		);
		if (dup) return "slug";
	}
	return null;
}

/** 다른 글을 가리키는 칸(태그 · 시리즈 등)의 값을 그 글들의 제목으로. 찾지 못한 id는 버린다. */
export function relationNames(source: { entries: readonly Entry[] }, value: unknown): string[] {
	const ids = Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
	return ids.flatMap((id) => {
		const found = source.entries.find((entry) => entry.id === id);
		return found === undefined ? [] : [titleOf(found)];
	});
}

/** 아직 저장하지 않은 새 글: 원문 언어의 초안, 템플릿 · 폴더가 있으면 그대로 시작한다. */
export function blankEntry(
	source: { schema: Schema; templates: readonly Template[] },
	collection: string,
	templateId?: string,
	folderId?: string,
): Entry {
	const locale = source.schema.locales[0] ?? "ko";
	const template = source.templates.find((item) => item.id === templateId && item.collection === collection);
	const now = new Date();
	return {
		id: NEW_ENTRY,
		collection,
		locale,
		source_locale: locale,
		folder_id: folderId ?? null,
		slug: null,
		published_at: null,
		created_at: now,
		updated_at: now,
		locales: { [locale]: "draft" },
		fields: {},
		body: template?.content ?? { blocks: [{ id: `${NEW_ENTRY}-1`, type: "paragraph", content: [] }] },
	};
}
