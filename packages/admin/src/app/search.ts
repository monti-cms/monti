import { z } from "zod";

// 주소에 남기는 화면 상태. 틀린 값은 버리고(없는 것으로) 화면을 그대로 연다.

const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

const picked = z.array(z.string().min(1)).readonly();

/** `/c/:collection?folder&q&status&where&sort&order&entry&locale`. 없는 상태 · 열은 목록 화면이 스키마를 보고 거른다. */
export const listSearch = z.object({
	/** 폴더 id. 없으면 최상위. */
	folder: optional(z.string().min(1)),
	q: optional(z.string().min(1).max(200)),
	/** 함께 고른 상태들. */
	status: optional(picked),
	/** 열마다 고른 값들. */
	where: optional(z.record(z.string().min(1), picked)),
	/** 정렬한 열과 방향. 없으면 만든 때 내림차순. */
	sort: optional(z.string().min(1)),
	order: optional(z.enum(["asc", "desc"])),
	/** `body: false` 컬렉션의 오른쪽 상세 패널에서 연 항목 id(`"new"` 포함). */
	entry: optional(z.string().min(1)),
	locale: optional(z.string().min(1)),
});

/** `/c/:collection/:id?locale&template&folder`. `template`·`folder`는 새 글(`new`)이 시작할 값이다. */
export const entrySearch = z.object({
	locale: optional(z.string().min(1)),
	template: optional(z.string().min(1)),
	folder: optional(z.string().min(1)),
});

/** `/media?folder&file` */
export const mediaSearch = z.object({
	folder: optional(z.string().min(1)),
	file: optional(z.string().min(1)),
});

/** `/sign-in?next=/c/posts` */
export const signInSearch = z.object({
	next: optional(z.string().min(1)),
});

/** 설정 탭. `컬렉션` 탭은 탭 안의 자리까지 주소에 담아 제 라우트(`settings/collections`)를 따로 갖는다. */
export const SETTINGS_TABS = ["site", "languages", "admin"] as const;

/** 필드 · 분기의 자리. 손으로 적은 `?field=true`는 라우터가 참 · 숫자 · `null`로 읽으므로 이름으로 되돌린다. */
const schemaPath = z.preprocess(
	(value) => (value === null || typeof value === "boolean" || typeof value === "number" ? String(value) : value),
	z.string().min(1),
);

/** `/settings/collections/:collection?view&field&new&in`. 필드 · 분기의 자리는 `hero.영상.url`처럼 점으로 잇는다. */
export const collectionsSearch = z.object({
	/** `필드` 보기. 없으면 `기본` 보기. */
	view: optional(z.enum(["fields"])),
	/** 오른쪽 패널에 연 필드. */
	field: optional(schemaPath),
	new: optional(z.enum(["collection", "field"])),
	/** 새 하위 필드를 넣을 분기. */
	in: optional(schemaPath),
});

/** 도구 내장 탭. */
export const TOOLS_TABS = ["keys", "templates"] as const;

/** 주소의 탭 이름. 모르는 탭이면 없는 것으로. */
export const tabOf = <T extends string>(tabs: readonly T[], value: string): T | undefined =>
	tabs.find((tab) => tab === value);
