import type { Doc, CoreEntry as Entry, In } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import {
	draftOf,
	draftSlugs,
	isLive,
	newSnapshot,
	nextTime,
	publishedOf,
	rejectTakenSlug,
	snapshotOf,
	withCopy,
	withoutSnapshot,
} from "./entry-copy.ts";
import { listEntries } from "./entry-list.ts";
import { addLocale, removeLocale, setSourceLocale } from "./entry-locales.ts";
import { rejectInvalidPublication, rejectStalePublication } from "./publication-guard.ts";
import { rejectUnpublishable } from "./publish-check.ts";
import { found, type Handlers, type Step } from "./store.ts";

// `entries`의 메모리 작업. 언어마다의 작업본과 발행본은 `entry-copy.ts`, 언어를 더하고 빼는 작업은 `entry-locales.ts`, 목록은
// `entry-list.ts`에 있다. core와 다른 점은 `memory-client.ts` 머리말에 모아 적는다.

/** 같은 컬렉션 · 언어의 작업본이 아직 쓰지 않은 `base`, `<base>-2`, `<base>-3`… 가운데 첫 번째. */
function freeSlug(state: Fixtures, collection: string, locale: string, base: string): string {
	const taken = draftSlugs(state, collection, locale);
	let slug = base;
	for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
	return slug;
}

/** 관계 필드 값이 `from`을 가리키는지. */
const refers = (value: unknown, from: string) => (Array.isArray(value) ? value.includes(from) : value === from);

/** 관계 필드 값에서 `from`을 `into`로 바꾼 값. */
function swapped(value: unknown, from: string, into: string): unknown {
	if (Array.isArray(value)) return value.map((id) => (id === from ? into : id));
	return value === from ? into : value;
}

/** 글의 `locale` 발행 상태를 바꾼다: `publishedAt`이 있으면 지금 작업본을 발행본으로 남기고, `null`이면 발행본을 지운다. */
function setPublication(state: Fixtures, entry: Entry, locale: string, publishedAt: Date | null): Step<Entry> {
	const draft = draftOf(state, entry, locale);
	const status = publishedAt === null ? ("draft" as const) : ("published" as const);
	const locales = { ...entry.locales, [locale]: status };
	const { next } = withCopy(
		state,
		entry,
		locale,
		{ published_at: publishedAt, published_updated_at: publishedAt === null ? null : draft.updated_at },
		{ locales },
	);
	const rest = withoutSnapshot(state, entry, locale);
	const publishedSnapshots = publishedAt === null ? rest : { ...rest, ...newSnapshot(draft, publishedAt) };
	const updated = { ...next, publishedSnapshots };
	const written = found(updated.entries, entry.id, "글");
	return {
		out: publishedAt === null ? draftOf(updated, written, locale) : publishedOf(updated, written, locale),
		next: updated,
	};
}

/** 새 글(원문 언어의 초안)을 맨 앞에 더한다. 주소가 겹치면 거절한다. */
function created(state: Fixtures, input: In<"entries", "create">) {
	rejectTakenSlug(state, input);
	const now = new Date();
	const entry: Entry = {
		id: crypto.randomUUID(),
		collection: input.collection,
		locale: input.locale,
		source_locale: input.locale,
		folder_id: input.folder_id ?? null,
		slug: input.slug ?? null,
		published_at: null,
		published_updated_at: null,
		created_at: now,
		updated_at: now,
		locales: { [input.locale]: "draft" },
		fields: input.fields ?? {},
		body: input.body as Doc | undefined,
	};
	return { out: entry, next: { ...state, entries: [entry, ...state.entries] } };
}

/** 글 하나의 `locale`(생략하면 원문 언어) 작업본과, 글 전체의 폴더를 고친다. 다른 언어의 작업본은 그대로다. */
function updatedOne(state: Fixtures, input: Exclude<In<"entries", "update">, { ids: unknown }>): Step<Entry> {
	const entry = found(state.entries, input.id, "글");
	const locale = input.locale ?? entry.source_locale;
	const prev = draftOf(state, entry, locale);
	if (
		input.expected_updated_at !== undefined &&
		new Date(input.expected_updated_at).getTime() !== prev.updated_at.getTime()
	) {
		throw new AdminClientError("CONFLICT", "다른 수정과 충돌했어요");
	}
	const { id, collection, fields, body } = prev;
	const slug = input.slug === undefined ? prev.slug : input.slug;
	rejectTakenSlug(state, { id, collection, locale, slug });
	const folder_id = input.folder_id === undefined ? entry.folder_id : input.folder_id;
	const edited = input.slug !== undefined || input.fields !== undefined || input.body !== undefined;
	if (!edited) return withCopy(state, entry, locale, {}, { folder_id });
	const live = entry.locales[locale] === "published";
	const { out, next } = withCopy(
		state,
		entry,
		locale,
		{
			slug,
			fields: input.fields ?? fields,
			body: input.body === undefined ? body : (input.body as Doc),
			updated_at: nextTime(prev),
		},
		{ folder_id, locales: live ? { ...entry.locales, [locale]: "changed" } : entry.locales },
	);
	// 픽스처에 발행본이 따로 없으면 고치기 전의 작업본이 발행본이다.
	if (!live || snapshotOf(state, entry, locale) !== undefined) return { out, next };
	const kept = newSnapshot(prev, prev.published_at ?? prev.updated_at, prev.published_updated_at ?? prev.updated_at);
	return { out, next: { ...next, publishedSnapshots: { ...state.publishedSnapshots, ...kept } } };
}

/** 최상위 관계 필드에서 `from_id`를 가리키던 모든 언어의 작업본이 `into_id`를 가리키게 한다. */
function replacedReferences(state: Fixtures, input: In<"entries", "replaceReferences">) {
	const { from_id, into_id } = input;
	const target = found(state.entries, from_id, "글").collection;
	const updated = new Set<string>();
	let next = state;
	for (const { id, collection, locales } of state.entries) {
		const relations = Object.entries(state.schema.collections[collection]?.fields ?? {})
			.filter(([, field]) => field.type === "relation" && field.to === target)
			.map(([key]) => key);
		for (const locale of relations.length === 0 ? [] : Object.keys(locales)) {
			const entry = found(next.entries, id, "글");
			const draft = draftOf(next, entry, locale);
			const keys = relations.filter((key) => refers(draft.fields[key], from_id));
			if (keys.length === 0) continue;
			const swaps = Object.fromEntries(keys.map((key) => [key, swapped(draft.fields[key], from_id, into_id)]));
			const copy = { fields: { ...draft.fields, ...swaps }, updated_at: nextTime(draft) };
			next = withCopy(next, entry, locale, copy).next;
			updated.add(id);
		}
	}
	return { out: { from_id, into_id, updated_ids: [...updated] }, next };
}

export const entries: Handlers<"entries"> = {
	list: (state, input) => ({ out: listEntries(state, input) }),
	get: (state, input) => {
		const entry = found(state.entries, input.id, "글");
		const locale = input.locale ?? entry.source_locale;
		return { out: input.draft === false ? publishedOf(state, entry, locale) : draftOf(state, entry, locale) };
	},
	create: created,
	update: (state, input) => {
		if (!("ids" in input)) return updatedOne(state, input);
		for (const id of input.ids) found(state.entries, id, "글");
		const ids = new Set(input.ids);
		const moved = state.entries.map((entry) => (ids.has(entry.id) ? { ...entry, folder_id: input.folder_id } : entry));
		const out = input.ids.map((id) => ({ id, folder_id: input.folder_id }));
		return { out, next: { ...state, entries: moved } };
	},
	publish: (state, input) => {
		rejectInvalidPublication(input, true);
		const entry = found(state.entries, input.id, "글");
		const { locale } = input;
		const draft = draftOf(state, entry, locale);
		rejectStalePublication(input, draft);
		rejectUnpublishable(state, draft, locale);
		// core처럼 시각 없이 다시 발행하면 그 언어가 처음 발행된 시각을 둔다. 처음 발행이면 지금이다.
		const kept = isLive(entry, locale) ? draft.published_at : null;
		const at = input.published_at === undefined ? (kept ?? new Date()) : new Date(input.published_at);
		return setPublication(state, entry, locale, at);
	},
	unpublish: (state, input) => {
		rejectInvalidPublication(input, false);
		const entry = found(state.entries, input.id, "글");
		rejectStalePublication(input, draftOf(state, entry, input.locale));
		return setPublication(state, entry, input.locale, null);
	},
	duplicate: (state, input) => {
		const { collection, source_locale, folder_id, slug, fields, body } = found(state.entries, input.id, "글");
		const copySlug = slug === null ? null : freeSlug(state, collection, source_locale, `${slug}-copy`);
		// core처럼 원문 언어만 새 글로 만든다.
		const copy = { collection, locale: source_locale, folder_id, slug: input.slug ?? copySlug, fields, body };
		return created(state, copy);
	},
	replaceReferences: replacedReferences,
	addLocale,
	removeLocale,
	setSourceLocale,
};
