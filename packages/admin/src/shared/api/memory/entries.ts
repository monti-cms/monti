import type { Doc, Entry, In } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { listEntries } from "./entry-list.ts";
import { rejectUnpublishable } from "./publish-check.ts";
import { found, type Handlers, replaced } from "./store.ts";

// `entries`의 메모리 작업. 픽스처의 글은 원문 언어의 작업본 한 벌이고, 언어별 상태는 `locales`에 있다.
// 목록은 `entry-list.ts`에 있다. core와 다른 점은 `memory-client.ts` 머리말에 모아 적는다.

/** 글 하나를 바꾼 픽스처와 바뀐 글. */
function touched(state: Fixtures, id: string, change: (entry: Entry) => Entry) {
	const entry = change(found(state.entries, id, "글"));
	return { out: entry, next: { ...state, entries: replaced(state.entries, id, () => entry) } };
}

/** 같은 컬렉션에서 아직 쓰지 않은 `base`, `<base>-2`, `<base>-3`… 가운데 첫 번째. */
function freeSlug(state: Fixtures, collection: string, base: string): string {
	const taken = new Set(state.entries.filter((entry) => entry.collection === collection).map((entry) => entry.slug));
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

/** `draft: false` 요청일 때 발행본 스냅샷으로 투영한다. 발행본이 없으면 `NOT_FOUND`. */
function publishedView(state: Fixtures, entry: Entry, locale?: string): Entry {
	const target = locale ?? entry.source_locale;
	if (!Object.hasOwn(entry.locales, target) || entry.locales[target] === "draft") {
		throw new AdminClientError("NOT_FOUND", `발행본이 없다: ${entry.id}`);
	}
	const snap = state.publishedSnapshots[entry.id];
	if (snap === undefined) return { ...entry, locale: target };
	return {
		...entry,
		locale: target,
		slug: snap.slug,
		fields: structuredClone(snap.fields),
		body: snap.body ? structuredClone(snap.body) : undefined,
		published_at: snap.published_at,
	};
}

/** 글에 없는 언어면 거절한다. */
function rejectMissingLocale(entry: Entry, locale: string): void {
	if (!Object.hasOwn(entry.locales, locale)) {
		throw new AdminClientError("NOT_FOUND", `글에 없는 언어다: ${locale}`);
	}
}

/** `entry`의 특정 언어 발행 상태를 바꾼다. 없는 언어면 `NOT_FOUND`. */
function setPublication(
	state: Fixtures,
	id: string,
	locale: string | undefined,
	nextStatus: "published" | "draft",
	publishedAt: Date | null,
) {
	const step = touched(state, id, (entry) => {
		const target = locale ?? entry.source_locale;
		rejectMissingLocale(entry, target);
		return { ...entry, published_at: publishedAt, locales: { ...entry.locales, [target]: nextStatus } };
	});
	const nextSnapshots = { ...step.next.publishedSnapshots };
	if (nextStatus === "published" && publishedAt !== null) {
		nextSnapshots[id] = {
			slug: step.out.slug,
			fields: structuredClone(step.out.fields),
			body: step.out.body ? structuredClone(step.out.body) : null,
			published_at: publishedAt,
		};
	} else {
		delete nextSnapshots[id];
	}
	return { out: step.out, next: { ...step.next, publishedSnapshots: nextSnapshots } };
}

/** 새 글(원문 언어의 초안)을 맨 앞에 더한다. 주소가 겹치면 거절한다. */
function created(state: Fixtures, input: In<"entries", "create">) {
	if (input.slug) {
		const dup = state.entries.some((item) => item.collection === input.collection && item.slug === input.slug);
		if (dup) throw new AdminClientError("CONFLICT", `이미 쓰고 있는 슬러그다: ${input.slug}`);
	}
	const now = new Date();
	const entry: Entry = {
		id: crypto.randomUUID(),
		collection: input.collection,
		locale: input.locale,
		source_locale: input.locale,
		folder_id: input.folder_id ?? null,
		slug: input.slug ?? null,
		published_at: null,
		created_at: now,
		updated_at: now,
		locales: { [input.locale]: "draft" },
		fields: input.fields ?? {},
		body: input.body as Doc | undefined,
	};
	return { out: entry, next: { ...state, entries: [entry, ...state.entries] } };
}

export const entries: Handlers<"entries"> = {
	list: (state, input) => ({ out: listEntries(state, input) }),
	get: (state, input) => {
		if ("id" in input) {
			const entry = found(state.entries, input.id, "글");
			if (input.draft === false) return { out: publishedView(state, entry, input.locale) };
			return { out: entry };
		}
		const entry = state.entries.find(
			(item) => item.collection === input.collection && item.slug === input.slug && input.locale in item.locales,
		);
		if (entry === undefined) throw new AdminClientError("NOT_FOUND", `글이 없다: ${input.slug}`);
		if (input.draft === false) return { out: publishedView(state, entry, input.locale) };
		return { out: entry };
	},
	create: created,
	update: (state, input) => {
		if ("ids" in input) {
			for (const id of input.ids) found(state.entries, id, "글");
			const ids = new Set(input.ids);
			const moved = state.entries.map((entry) =>
				ids.has(entry.id) ? { ...entry, folder_id: input.folder_id } : entry,
			);
			const out = input.ids.map((id) => ({ id, folder_id: input.folder_id }));
			return { out, next: { ...state, entries: moved } };
		}
		const prev = found(state.entries, input.id, "글");
		if (input.expected_updated_at !== undefined) {
			const expectedMs = new Date(input.expected_updated_at).getTime();
			if (expectedMs !== prev.updated_at.getTime()) {
				throw new AdminClientError("CONFLICT", "다른 수정과 충돌했어요");
			}
		}
		const nextSlug = input.slug === undefined ? prev.slug : input.slug;
		if (nextSlug) {
			const dup = state.entries.some(
				(item) => item.collection === prev.collection && item.id !== prev.id && item.slug === nextSlug,
			);
			if (dup) throw new AdminClientError("CONFLICT", `이미 쓰고 있는 슬러그다: ${nextSlug}`);
		}
		const contentEdited = input.slug !== undefined || input.fields !== undefined || input.body !== undefined;
		const target = input.locale ?? prev.source_locale;
		const wasPublished = prev.locales[target] === "published";
		const nextLocales =
			contentEdited && wasPublished ? { ...prev.locales, [target]: "changed" as const } : prev.locales;
		const nextUpdatedAt = contentEdited
			? new Date(Math.max(Date.now(), prev.updated_at.getTime() + 1))
			: prev.updated_at;
		const nextSnapshots =
			contentEdited && wasPublished && state.publishedSnapshots[prev.id] === undefined
				? {
						...state.publishedSnapshots,
						[prev.id]: {
							slug: prev.slug,
							fields: structuredClone(prev.fields),
							body: prev.body ? structuredClone(prev.body) : null,
							published_at: prev.published_at ?? prev.updated_at,
						},
					}
				: state.publishedSnapshots;
		const step = touched(state, input.id, (entry) => ({
			...entry,
			slug: nextSlug,
			folder_id: input.folder_id === undefined ? entry.folder_id : input.folder_id,
			fields: input.fields ?? entry.fields,
			body: input.body === undefined ? entry.body : (input.body as Doc),
			locales: nextLocales,
			updated_at: nextUpdatedAt,
		}));
		return { out: step.out, next: { ...step.next, publishedSnapshots: nextSnapshots } };
	},
	publish: (state, input) => {
		const entry = found(state.entries, input.id, "글");
		const target = input.locale ?? entry.source_locale;
		rejectMissingLocale(entry, target);
		rejectUnpublishable(state, entry, target);
		const status = entry.locales[target];
		// core처럼 시각 없이 다시 발행하면 그 언어가 처음 발행된 시각을 둔다. 처음 발행이면 지금이다.
		const kept = status === "published" || status === "changed" ? entry.published_at : null;
		const at = input.published_at === undefined ? (kept ?? new Date()) : new Date(input.published_at);
		return setPublication(state, input.id, input.locale, "published", at);
	},
	unpublish: (state, input) => setPublication(state, input.id, input.locale, "draft", null),
	duplicate: (state, input) => {
		const { collection, source_locale, folder_id, slug, fields, body } = found(state.entries, input.id, "글");
		const copySlug = slug === null ? null : freeSlug(state, collection, `${slug}-copy`);
		// core처럼 원문 언어만 새 글로 만든다.
		const copy = { collection, locale: source_locale, folder_id, slug: input.slug ?? copySlug, fields, body };
		return created(state, copy);
	},
	replaceReferences: (state, input) => {
		const target = found(state.entries, input.from_id, "글").collection;
		const updated: string[] = [];
		const next = state.entries.map((entry) => {
			const relations = Object.entries(state.schema.collections[entry.collection]?.fields ?? {}).filter(
				([key, field]) => field.type === "relation" && field.to === target && refers(entry.fields[key], input.from_id),
			);
			if (relations.length === 0) return entry;
			const fields = { ...entry.fields };
			for (const [key] of relations) fields[key] = swapped(fields[key], input.from_id, input.into_id);
			updated.push(entry.id);
			return { ...entry, fields, updated_at: new Date() };
		});
		const out = { from_id: input.from_id, into_id: input.into_id, updated_ids: updated };
		return { out, next: { ...state, entries: next } };
	},
	addLocale: (state, input) =>
		touched(state, input.id, (entry) => {
			if (Object.hasOwn(entry.locales, input.locale)) {
				throw new AdminClientError("CONFLICT", `글에 이미 있는 언어다: ${input.locale}`);
			}
			return { ...entry, locales: { ...entry.locales, [input.locale]: "draft" } };
		}),
	removeLocale: (state, input) => {
		const { next } = touched(state, input.id, (entry) => {
			if (input.locale === entry.source_locale) {
				throw new AdminClientError("BAD_REQUEST", "원문 언어는 지울 수 없다");
			}
			rejectMissingLocale(entry, input.locale);
			const { [input.locale]: _removed, ...locales } = entry.locales;
			return { ...entry, locales };
		});
		return { out: { id: input.id, locale: input.locale }, next };
	},
	setSourceLocale: (state, input) =>
		touched(state, input.id, (entry) => {
			rejectMissingLocale(entry, input.locale);
			return { ...entry, source_locale: input.locale, locale: input.locale };
		}),
};
