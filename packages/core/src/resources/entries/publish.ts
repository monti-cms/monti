import { z } from "zod";
import { MontiError } from "../../engine/errors";
import type { FieldSchema, WriteContext } from "../../engine/types";
import { collectionOf } from "../_shared/collection";
import { timestampInput, uuidInput } from "../_shared/input";
import { rejectStale } from "../_shared/updated-at";
import { referencesOf, rejectInactive } from "./active";
import { saveCopy } from "./copies";
import { findLockedEntry } from "./locks";
import { findEntry } from "./read";
import type { ConditionalValue } from "./slots";
import { tablesOf } from "./tables";
import type { Entry } from "./types";
import { rejectTakenSlug } from "./validate";

/** 명시한 언어의 작업본과 발행본을 검토한 시각. 발행본이 없으면 null을 반드시 전달한다. */
const guardedPublicationInput = z.object({
	id: uuidInput,
	locale: z.string().min(1),
	expected_updated_at: timestampInput,
	expected_published: z.object({ updated_at: timestampInput, published_at: timestampInput }).nullable(),
});

export const publishInput = guardedPublicationInput.extend({ published_at: timestampInput.optional() });
export const unpublishInput = guardedPublicationInput;

/** 대상 글을 잠근 뒤 작업본과 같은 언어의 발행본이 검토한 상태와 모두 일치하는지 확인한다. */
async function reviewedDraft(input: z.infer<typeof guardedPublicationInput>, ctx: WriteContext): Promise<Entry> {
	const entry = await findLockedEntry(ctx, { id: input.id, locale: input.locale }, "draft");
	rejectStale(input.expected_updated_at, entry.updated_at);
	const expected = input.expected_published;
	const same =
		expected === null
			? entry.published_updated_at === null
			: entry.published_updated_at?.getTime() === new Date(expected.updated_at).getTime() &&
				entry.published_at?.getTime() === new Date(expected.published_at).getTime();
	if (!same) throw new MontiError("CONFLICT", "검토한 뒤 발행본이 바뀌었다");
	return entry;
}

/** 비어 있는 값인지: 없거나 빈 문자열이나 빈 목록. `0`과 `false`는 채워진 값이다. */
function isEmpty(value: unknown): boolean {
	return value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
}

/** `values`가 비워 둔 필수 필드의 경로. 선택한 분기의 필수 하위 필드도 보며, 고른 분기가 스키마에서 사라졌으면 거절한다. */
function emptyRequired(fields: Record<string, FieldSchema>, values: Record<string, unknown>, prefix = "fields") {
	return Object.entries(fields).flatMap(([key, field]): string[] => {
		const value = values[key];
		const path = `${prefix}.${key}`;
		if (isEmpty(value)) return field.required ? [path] : [];
		if (field.type !== "conditional") return [];
		const chosen = value as ConditionalValue;
		if (!Object.hasOwn(field.options, chosen.option)) {
			throw new MontiError("BAD_REQUEST", `"${path}" 필드에서 고른 분기가 스키마에 없다: ${chosen.option}`);
		}
		return emptyRequired(field.options[chosen.option].fields, chosen.fields, `${path}.fields`);
	});
}

/**
 * 슬러그나 필수 필드가 비어 있거나, 조건부 필드에서 고른 분기가 스키마에 없거나, 필드(필수 여부와 관계없이)나 본문이
 * 없는 대상이나 휴지통에 있는 대상을 참조하면 거절한다. 작업본은 휴지통에 있는 참조도 거르지 않고 읽으므로 여기서 모두
 * 검사한다.
 */
async function rejectUnfilled(ctx: WriteContext, entry: Entry): Promise<void> {
	if (entry.slug === null) throw new MontiError("BAD_REQUEST", "슬러그가 비어 있어 발행할 수 없다");
	const collection = collectionOf(ctx, entry.collection);
	const empty = emptyRequired(collection.fields, entry.fields);
	if (empty.length > 0) throw new MontiError("BAD_REQUEST", `필수 필드가 비어 있다: ${empty.join(", ")}`);
	await rejectInactive(ctx, referencesOf(collection, entry));
}

/**
 * 활성 글의 명시한 `locale`에서 검토한 작업본과 발행본이 현재와 일치할 때 작업본을 발행본으로 저장한다. `published_at`을 생략하면 처음
 * 발행은 지금, 다시 발행은 이미 발행된 시각이다. 발행본은 작업본의 `created_at`·`updated_at`을 그대로 받아, 그 언어가
 * 다시 `"published"` 상태가 된다.
 */
export async function publishEntry(input: z.infer<typeof publishInput>, ctx: WriteContext): Promise<Entry> {
	const entry = await reviewedDraft(input, ctx);
	const { id, locale, collection: name, slug } = entry;
	await rejectUnfilled(ctx, entry);
	await rejectTakenSlug(ctx, name, { id, locale, slug }, "published");
	const published_at = input.published_at ?? entry.published_at ?? new Date();
	const key = { entry_id: id, locale, status: "published" as const };
	const stamps = { created_at: entry.created_at, updated_at: entry.updated_at };
	await saveCopy(ctx, name, collectionOf(ctx, name), key, { slug, data: entry, published_at, stamps });
	return findEntry(ctx, { id, locale }, "published");
}

/** 명시한 언어의 검토 버전이 현재와 일치하면 발행본이 있을 때만 지우고 그 뒤의 작업본을 돌려준다. */
export async function unpublishEntry(input: z.infer<typeof unpublishInput>, ctx: WriteContext): Promise<Entry> {
	const entry = await reviewedDraft(input, ctx);
	await tablesOf(ctx.db)
		.deleteFrom(`${entry.collection}_data`)
		.where("entry_id", "=", entry.id)
		.where("locale", "=", entry.locale)
		.where("status", "=", "published")
		.execute();
	return findEntry(ctx, { id: entry.id, locale: entry.locale }, "draft");
}
