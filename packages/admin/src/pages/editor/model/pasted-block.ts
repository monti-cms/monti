import { z } from "zod";
import type { Block } from "../../../data/types.ts";
import { isSafeUrl } from "../../../shared/lib/safe-url.ts";
import type { BlockDefinitions } from "./block-registry.ts";
import { type RawMark, safeRawMark } from "./inline-adapter.ts";
import { fitsDefinition, type MarkRegistry, NO_CUSTOM_MARKS } from "./mark-registry.ts";
import { isInline } from "./table-adapter.ts";

// 붙여넣은 HTML에 담긴 블록 데이터를 거른다. 저장이 거절하는 값이 본문에 들어오면 그 뒤로 글 전체를 저장할 수 없다.

/** core가 모든 블록에서 검사하는 속성(`validateDoc`의 예약 속성)의 사본. 기준은 core이고 `core-rules.test.ts`가 지킨다. */
const RESERVED_ATTRS: Record<string, z.ZodType> = { mediaId: z.uuid(), mediaIds: z.array(z.uuid()) };

/** 블록을 중첩할 수 있는 깊이(core `MAX_DEPTH`의 사본, `core-rules.test.ts`가 지킨다). */
export const MAX_DEPTH = 32;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isSavableAttr = ([name, value]: [string, unknown]): boolean =>
	!Object.hasOwn(RESERVED_ATTRS, name) || RESERVED_ATTRS[name]?.safeParse(value).success === true;

/** 예약 속성(`mediaId` · `mediaIds`)이 core가 받는 값인지. 빼려는 속성(`undefined`)은 보지 않는다. */
export const isSavableAttrs = (attrs: Readonly<Record<string, unknown>>): boolean =>
	Object.entries(attrs).every((entry) => entry[1] === undefined || isSavableAttr(entry));

/** 붙여넣은 블록 속성에서 저장할 수 없는 미디어 id를 뺀다. 속성 묶음이 아니거나 남는 것이 없으면 `null`이다. */
export function pastedBlockAttrs(raw: unknown): Record<string, unknown> | null {
	const entries = isRecord(raw) ? Object.entries(raw).filter(isSavableAttr) : [];
	return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/** 등록된 맞춤 마크는 정의에 맞아야 한다. 링크 주소는 다듬지 않고 적힌 그대로 저장되므로 그대로 검사한다. 주소가 없는 링크는 거르지 않는다. */
const isSavableMark = (mark: unknown, marks: MarkRegistry): boolean => {
	const saved = safeRawMark(mark);
	return (
		saved !== null &&
		fitsDefinition(marks, saved) &&
		(saved.type !== "link" || saved.href === undefined || isSafeUrl(String((mark as RawMark).href)))
	);
};

function isSavableInline(node: unknown, marks: MarkRegistry): boolean {
	if (!isInline(node)) return false;
	if (node.type !== "text" || node.marks === undefined) return true;
	return Array.isArray(node.marks) && node.marks.every((mark) => isSavableMark(mark, marks));
}

const isOptionalList = (value: unknown, isValid: (each: unknown) => boolean): boolean =>
	value === undefined || (Array.isArray(value) && value.every(isValid));

/** 붙여넣을 곳: 사이트가 등록한 맞춤 블록 정의와 맞춤 마크, 감싼 블록의 단계 수. */
export interface PastePlace {
	definitions?: BlockDefinitions;
	marks?: MarkRegistry;
	baseDepth?: number;
}

/** 붙여넣은 블록을 본문에 넣어도 저장할 수 있는지: 종류와 id가 있고, 놓일 깊이와 안의 속성 · 글 · 자식이 모두 올바르다. */
export function isPastableBlock(
	raw: unknown,
	{ definitions, marks = NO_CUSTOM_MARKS, baseDepth = 0 }: PastePlace = {},
): raw is Block {
	const depth = baseDepth + 1;
	if (depth > MAX_DEPTH || !isRecord(raw)) return false;
	const { type, id, attrs, content, children } = raw;
	return (
		typeof type === "string" &&
		/^\S+$/.test(type) &&
		typeof id === "string" &&
		id !== "" &&
		(attrs === undefined || (isRecord(attrs) && Object.entries(attrs).every(isSavableAttr))) &&
		(definitions?.get(type)?.attrs?.safeParse(attrs ?? {}).success ?? true) &&
		isOptionalList(content, (node) => isSavableInline(node, marks)) &&
		isOptionalList(children, (child) => isPastableBlock(child, { definitions, marks, baseDepth: depth }))
	);
}
