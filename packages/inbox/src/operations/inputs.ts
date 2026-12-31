import { z } from "zod";

/** PostgreSQL `integer`와 `offset`이 담을 수 있는 최대값. */
const MAX_INTEGER = 2_147_483_647;

/** 주소에 담을 수 있는 최대 글자 수. */
const MAX_URL_LENGTH = 2048;

/** 대소문자 무관 UUID 입력을 소문자로 정규화한다(`z.toJSONSchema({ io: "input" })` 호환). */
const uuidInput = z.uuid().overwrite((id) => id.toLowerCase());

/**
 * `http:`·`https:` 절대 주소인지. URL 파서는 탭·줄바꿈을 지우고 읽으므로 제어 문자(U+0000~U+001F, U+007F)는 받은 글자
 * 그대로에서 찾는다.
 */
function isHttpUrl(url: string): boolean {
	const hasControl = [...url].some((character) => character <= "\u001f" || character === "\u007f");
	return !hasControl && /^https?:\/\//i.test(url) && URL.canParse(url);
}

const urlInput = z
	.string()
	.max(MAX_URL_LENGTH)
	.refine(isHttpUrl, "http 또는 https 주소여야 한다")
	.describe("http:// 또는 https://로 시작하는 주소");

const textInput = z.string().nullable().optional();

const linkInput = z.object({
	url: urlInput,
	title: textInput,
	description: textInput,
	image: urlInput.nullable().optional(),
	site_name: textInput,
});

/** 앞뒤 공백을 없앤 1~50자 태그들. 겹치는 태그는 첫 등장만 남기고, 남은 것이 30개까지다. */
const tagsInput = z
	.array(z.string().trim().min(1).max(50))
	.overwrite((tags) => [...new Set(tags)])
	.max(30);

const statusInput = z.enum(["inbox", "archived"]);

const entryLinkInput = z.object({ collection: z.string(), entry_id: uuidInput });

/** 조각의 내용: 만들 때와 하나를 고칠 때 함께 받는다. */
const contentShape = {
	title: z.string().trim().nullable().optional(),
	link: linkInput.nullable().optional(),
	body: z.unknown().optional().describe("리치 텍스트 본문(Doc)"),
	tags: tagsInput.optional(),
	status: statusInput.optional(),
	entries: z.array(entryLinkInput).optional(),
};

/** `collection`과 `entry_id`를 둘 다 주었거나 둘 다 생략했는지. */
function isWholeLink(input: { collection?: string; entry_id?: string }): boolean {
	return (input.collection === undefined) === (input.entry_id === undefined);
}

/** `inbox.list` 입력 스키마. */
export const listInput = z
	.object({
		status: statusInput.optional(),
		tag: z.string().optional(),
		search: z.string().min(1).max(200).optional(),
		has_link: z.boolean().optional(),
		has_media: z.boolean().optional(),
		collection: z.string().optional().describe("entry_id와 함께 지정하면 그 글에 연결된 조각만 찾는다"),
		entry_id: uuidInput.optional().describe("collection과 함께 지정하면 그 글에 연결된 조각만 찾는다"),
		sort: z.enum(["created_at", "updated_at"]).optional(),
		order: z.enum(["asc", "desc"]).optional(),
		limit: z.number().int().min(1).max(200).optional(),
		offset: z.number().int().min(0).max(MAX_INTEGER).optional(),
	})
	.refine(isWholeLink, "collection과 entry_id는 함께 지정해야 한다");

/** `inbox.tags` 입력 스키마. */
export const tagCountInput = z.object({ status: statusInput.optional() });

/** `inbox.get` 입력 스키마. */
export const idInput = z.object({ id: uuidInput });

/** `inbox.create` 입력 스키마. */
export const createInput = z.object(contentShape);

/** 다건 쓰기의 대상: 1~100개를 받고, 겹치는 `id`는 하나만 남긴다. */
const idsInput = z
	.array(uuidInput)
	.min(1)
	.max(100)
	.overwrite((ids) => [...new Set(ids)]);

/** AI 도구는 갈래의 속성을 하나로 합쳐 보이므로, 두 갈래에 있는 `status`는 어느 쪽에서 읽어도 같은 설명을 둔다. */
const STATUS_RULE = "단건(id)이면 생략할 수 있고, 다건(ids)이면 모든 조각에 넣을 상태로 꼭 지정한다";

const updateOneInput = z
	.strictObject({
		id: uuidInput.describe("단건 수정: 고칠 조각 하나. 다건(ids)과 함께 쓸 수 없다"),
		title: contentShape.title.describe("단건(id) 수정에서만: 새 제목. null이면 비운다"),
		link: contentShape.link.describe("단건(id) 수정에서만: 통째로 바꿀 링크. null이면 비운다"),
		body: contentShape.body.describe("단건(id) 수정에서만: 통째로 바꿀 본문(Doc). null이면 비운다"),
		tags: contentShape.tags.describe("단건(id) 수정에서만: 통째로 바꿀 태그 목록"),
		status: contentShape.status.describe(STATUS_RULE),
		entries: contentShape.entries.describe("단건(id) 수정에서만: 통째로 바꿀 글 연결 목록"),
		expected_updated_at: z.iso
			.datetime({ offset: true })
			.optional()
			.describe("단건(id) 수정에서만: 읽어 둔 updated_at. 그사이 바뀌었으면 거절한다"),
	})
	.describe("단건 수정: 보낸 항목만 바꾼다");

const updateManyInput = z
	.strictObject({
		ids: idsInput.describe("다건 수정: 상태(status)만 함께 바꿀 조각 1~100개. 단건(id)과 함께 쓸 수 없다"),
		status: statusInput.describe(STATUS_RULE),
	})
	.describe("다건 수정: 여러 조각의 상태를 한 번에 바꾼다");

/** `inbox.update` 입력 스키마: 조각 하나를 고치거나 여러 조각의 상태를 바꾼다. */
export const updateInput = z.union([updateOneInput, updateManyInput]);

/** `inbox.delete` 입력 스키마: 조각 하나 또는 여러 조각. */
export const deleteInput = z.union([
	z
		.strictObject({ id: uuidInput.describe("단건 삭제: 지울 조각 하나. 다건(ids)과 함께 쓸 수 없다") })
		.describe("단건 삭제"),
	z
		.strictObject({ ids: idsInput.describe("다건 삭제: 함께 지울 조각 1~100개. 단건(id)과 함께 쓸 수 없다") })
		.describe("다건 삭제: 하나라도 없으면 모두 지우지 않는다"),
]);
