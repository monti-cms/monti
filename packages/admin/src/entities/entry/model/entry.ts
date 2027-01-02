import type { Entry, Schema, Template } from "../../../data/types.ts";
import { representativeTextFieldKey, representativeTextValue } from "../../../shared/lib/entry-title.ts";

// 글 한 편을 다루는 순수 함수. 데이터 묶음은 필요한 부분(`schema`)만 받는다:
// 픽스처 한 벌을 그대로 넘겨도 되고, 쿼리로 받은 값을 모아 넘겨도 된다.

/** 새 글의 편집 주소에 쓰는 id(`/c/posts/new`). 저장하기 전의 글이다. */
export const NEW_ENTRY = "new";

/** 글의 편집 화면이 있는 관리자 안의 자리. */
export function entryPath({ collection, id }: Pick<Entry, "collection" | "id">): string {
	return `/c/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`;
}

/** 글의 보이는 제목: 스키마가 있으면 대표 `text` 필드(`title` → `name` → 첫 `text` 필드) 값, 없으면 `title`·`name` 문자열. 빈 글자면 빈 글자. */
export function titleOf(entry: Entry, schema: Schema | undefined): string {
	if (schema !== undefined) {
		return representativeTextValue(entry.fields, schema.collections[entry.collection]?.fields);
	}
	if (typeof entry.fields.title === "string") return entry.fields.title;
	if (typeof entry.fields.name === "string") return entry.fields.name;
	return "";
}

/** 글 한 편이 어느 언어라도 `published` 또는 `changed` 상태인지 판정한다(`TRH-RST-1`). */
export function entryHasPublished(entry: Entry): boolean {
	return Object.values(entry.locales).some((state) => state === "published" || state === "changed");
}

/** 컬렉션의 제목 필드 키(`title` → `name` → 첫 최상위 `text` 필드, 모두 `type === "text"`만 인정, 없으면 `"title"`). */
export function titleFieldKey(source: { schema: Schema }, collection: string): string {
	return representativeTextFieldKey(source.schema.collections[collection]?.fields) ?? "title";
}

/** 아직 저장하지 않은 새 글: `locale`의 초안. 그 컬렉션의 템플릿이면 본문을, 폴더가 있으면 자리를 그대로 시작한다. */
export function blankEntry(collection: string, locale: string, template?: Template, folderId?: string): Entry {
	const now = new Date().toISOString();
	return {
		id: NEW_ENTRY,
		collection,
		locale,
		source_locale: locale,
		folder_id: folderId ?? null,
		slug: null,
		published_at: null,
		published_updated_at: null,
		created_at: now,
		updated_at: now,
		// 아직 서버에서 발급한 버전은 없다. 새 글 저장 전까지 이 값은 요청에 쓰지 않는다.
		version: "v1:1:1",
		published_version: null,
		locales: { [locale]: "draft" },
		fields: {},
		body:
			template?.collection === collection
				? template.content
				: { blocks: [{ id: `${NEW_ENTRY}-1`, type: "paragraph", content: [] }] },
	};
}
