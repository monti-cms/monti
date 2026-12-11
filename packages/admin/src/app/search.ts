import { z } from "zod";

// 주소에 남기는 화면 상태(plan §3.5). 틀린 값은 버리고(없는 것으로) 화면을 그대로 연다.

const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

/** 목록을 정렬할 수 있는 열(core `sort`): 제목, 주소, 수정한 날, 발행한 날, 만든 날. */
const LIST_SORTS = ["title", "slug", "updated_at", "published_at", "created_at"] as const;
export type ListSort = (typeof LIST_SORTS)[number];

/** `#/c/:collection?status&locale&folder&q&in&scope&page&sort&order&date&rel` */
export const listSearch = z.object({
	/** 발행 상태(core `publication`). */
	status: optional(z.enum(["draft", "published", "changed"])),
	locale: optional(z.string().min(1)),
	/** 연 폴더 id. 없으면 맨 위. */
	folder: optional(z.string().min(1)),
	q: optional(z.string().min(1).max(200)),
	/** 찾을 곳(core `search_in`). 없으면 전체. */
	in: optional(z.enum(["title", "slug", "body"])),
	/** 폴더 안에서 모든 폴더를 찾는다(검색어가 있을 때만 쓰인다). */
	scope: optional(z.literal("all")),
	page: optional(z.coerce.number().int().min(1)),
	/** 정렬 열. 없으면 수정한 날. */
	sort: optional(z.enum(LIST_SORTS)),
	/** 정렬 방향. 없으면 날짜는 최근부터(`desc`), 글자는 오름차순(`asc`). */
	order: optional(z.enum(["asc", "desc"])),
	/** 수정한 날로 거르기(core `where.updated_at.from`). */
	date: optional(z.enum(["today", "7d", "30d"])),
	/** 관계 필드로 거르기: 필드 이름 → 가리키는 글 id(core `where.<field>.eq`). */
	rel: optional(z.record(z.string().min(1), z.string().min(1))),
});
export type ListSearch = z.infer<typeof listSearch>;

/** `#/c/:collection/:id?locale` */
export const entrySearch = z.object({ locale: optional(z.string().min(1)) });

/** `#/media?folder&file` */
export const mediaSearch = z.object({
	folder: optional(z.string().min(1)),
	file: optional(z.string().min(1)),
});

/** `#/settings/:tab`의 탭(#564 settings). */
const SETTINGS_TABS = ["site", "languages", "collections", "admin"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
export const settingsTab = (value: string): SettingsTab | undefined => SETTINGS_TABS.find((tab) => tab === value);
