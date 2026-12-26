import type { Block, CoreEntry as Entry, Field } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { draftOf, isLive, snapshotOf } from "./entry-copy.ts";

// 발행 전 검사(core `entries.publish`의 거절 규칙): 빈 슬러그 · 빈 필수 필드 · 없는 대상이나 휴지통에 있는 대상 · 이미 발행된 주소.

/** 비어 있는 값인지. `0`과 `false`는 채워진 값이다. */
export const isEmpty = (value: unknown): boolean =>
	value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

const refuse = (message: string) => new AdminClientError("BAD_REQUEST", message);

/** 조건부 필드는 고른 분기의 하위 필드로 펼친, 필드마다의 경로 · 정의 · 값. 분기가 스키마에 없으면 거절한다. */
function slotsOf(fields: Record<string, Field>, values: Record<string, unknown>, prefix = "") {
	return Object.entries(fields).flatMap(([key, field]): { path: string; field: Field; value: unknown }[] => {
		const path = `${prefix}${key}`;
		const value = values[key];
		const slot = { path, field, value };
		if (field.type !== "conditional" || isEmpty(value)) return [slot];
		const chosen = value as { option: string; fields?: Record<string, unknown> };
		const branch = Object.hasOwn(field.options, chosen.option) ? field.options[chosen.option] : undefined;
		if (branch === undefined) throw refuse(`"${path}" 필드에서 고른 분기가 스키마에 없다: ${chosen.option}`);
		return [slot, ...slotsOf(branch.fields, chosen.fields ?? {}, `${path}.${chosen.option}.`)];
	});
}

/** 본문 블록 트리가 가리키는 파일의 id. */
function mediaIdsIn(blocks: readonly Block[]): unknown[] {
	return blocks.flatMap((block) => {
		const { mediaId, mediaIds } = block.attrs ?? {};
		return [mediaId ?? [], mediaIds ?? [], mediaIdsIn(block.children ?? [])].flat();
	});
}

/** `locale`로 지금 발행된 주소. 발행하지 않았으면 `null`. */
function publishedSlug(state: Fixtures, entry: Entry, locale: string): string | null {
	if (!isLive(entry, locale)) return null;
	return (snapshotOf(state, entry, locale) ?? draftOf(state, entry, locale)).slug;
}

/** 글의 `locale` 작업본 `entry`를 발행할 수 없으면 core와 같은 코드로 거절한다. */
export function rejectUnpublishable(state: Fixtures, entry: Entry, locale: string): void {
	if (isEmpty(entry.slug)) throw refuse("슬러그가 비어 있어 발행할 수 없다");
	const slots = slotsOf(state.schema.collections[entry.collection]?.fields ?? {}, entry.fields);
	const empty = slots.filter(({ field, value }) => field.required && isEmpty(value)).map(({ path }) => path);
	if (empty.length > 0) throw refuse(`필수 필드가 비어 있다: ${empty.join(", ")}`);
	const media = new Set(state.media.map((file) => file.id));
	const entriesIn = (collection: string) =>
		new Set(state.entries.filter((item) => item.collection === collection).map((item) => item.id));
	const rejectMissing = (path: string, value: unknown, active: ReadonlySet<unknown>) => {
		if (isEmpty(value) || [value].flat().every((id) => active.has(id))) return;
		throw refuse(`"${path}" 경로가 없거나 휴지통에 있는 대상을 참조한다`);
	};
	for (const { path, field, value } of slots) {
		if (field.type === "media") rejectMissing(path, value, media);
		if (field.type === "relation") rejectMissing(path, value, entriesIn(field.to));
	}
	rejectMissing("body", mediaIdsIn(entry.body?.blocks ?? []), media);
	const taken = state.entries.some(
		(item) =>
			item.id !== entry.id && item.collection === entry.collection && publishedSlug(state, item, locale) === entry.slug,
	);
	if (taken) throw new AdminClientError("CONFLICT", `다른 글이 이 슬러그로 발행되어 있다: ${entry.slug}`);
}
