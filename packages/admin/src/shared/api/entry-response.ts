import { isEntryVersion } from "@monti-cms/core/entry-version";
import { z } from "zod";
import type { Entry } from "../../data/types.ts";

const date = z.string().refine((value) => Number.isFinite(Date.parse(value)));
const version = z.string().refine(isEntryVersion);
const nullableText = z.string().nullable();

// 편집기에서 응답으로 믿을 글의 바깥 모양. 키와 각 값의 타입은 core의 JSON Entry에 맞춰 컴파일한다.
// 동적 필드와 커스텀 블록의 세부 규칙을 여기서 다시 검증하지 않는다.
const envelope = {
	id: z.string(),
	collection: z.string(),
	locale: z.string(),
	source_locale: z.string(),
	folder_id: nullableText,
	slug: nullableText,
	published_at: date.nullable(),
	published_updated_at: date.nullable(),
	version,
	published_version: version.nullable(),
	created_at: date,
	updated_at: date,
	locales: z.record(z.string(), z.enum(["draft", "published", "changed"])),
	fields: z.record(z.string(), z.unknown()),
	body: z
		.custom<NonNullable<Entry["body"]>>((value) => {
			if (!value || typeof value !== "object" || !("blocks" in value)) return false;
			return (
				Array.isArray(value.blocks) &&
				value.blocks.every(
					(block: unknown) =>
						block !== null &&
						typeof block === "object" &&
						"id" in block &&
						typeof block.id === "string" &&
						"type" in block &&
						typeof block.type === "string",
				)
			);
		})
		.optional(),
} satisfies Record<keyof Entry, z.ZodType>;

const response = z.object(envelope) satisfies z.ZodType<Entry>;

/** 성공 응답이 완전한 글인지 확인한다. 승인된 원래 응답을 그대로 쓰고 파싱된 복사본으로 바꾸지 않는다. */
export function isEntryResponse(
	value: unknown,
	target: Pick<Entry, "id" | "locale" | "collection"> & { bodyRequired?: boolean },
): value is Entry {
	const parsed = response.safeParse(value);
	if (!parsed.success) return false;
	const { id, locale, collection, locales, body } = parsed.data;
	return (
		id === target.id &&
		locale === target.locale &&
		collection === target.collection &&
		Object.hasOwn(locales, locale) &&
		(!target.bodyRequired || body !== undefined)
	);
}
