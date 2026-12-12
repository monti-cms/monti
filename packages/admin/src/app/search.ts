import { z } from "zod";

// 주소에 남기는 화면 상태(plan §3.5). 틀린 값은 버리고(없는 것으로) 화면을 그대로 연다.

const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

/** `#/c/:collection?status&locale&folder&q&page` */
export const listSearch = z.object({
	status: optional(z.enum(["draft", "published", "changed"])),
	locale: optional(z.string().min(1)),
	/** 폴더 id. `root`는 폴더 밖(맨 위). */
	folder: optional(z.string().min(1)),
	q: optional(z.string().min(1).max(200)),
	page: optional(z.coerce.number().int().min(1)),
});

/** `#/c/:collection/:id?locale&template`. `template`은 새 글(`new`)이 시작할 템플릿 id다. */
export const entrySearch = z.object({ locale: optional(z.string().min(1)), template: optional(z.string().min(1)) });

/** `#/media?folder&file` */
export const mediaSearch = z.object({
	folder: optional(z.string().min(1)),
	file: optional(z.string().min(1)),
});

/** `#/settings/:tab`의 탭(#564 settings). */
const SETTINGS_TABS = ["site", "languages", "collections", "admin"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
export const settingsTab = (value: string): SettingsTab | undefined => SETTINGS_TABS.find((tab) => tab === value);
