import type { Doc, CoreEntry as Entry, Field, In } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { canonicalEqual } from "../../lib/canonical-equal.ts";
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
import { copyRevision, issueVersion } from "./entry-version.ts";
import { rejectInvalidPublication, rejectInvalidUpdateVersion, rejectStalePublication } from "./publication-guard.ts";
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
	if (Array.isArray(value)) return [...new Set(value.map((id) => (id === from ? into : id)))];
	return value === from ? into : value;
}

/** 글의 `locale` 발행 상태를 바꾼다: `publishedAt`이 있으면 지금 작업본을 발행본으로 남기고, `null`이면 발행본을 지운다. */
function setPublication(state: Fixtures, entry: Entry, locale: string, publishedAt: Date | null): Step<Entry> {
	const draft = draftOf(state, entry, locale);
	if (publishedAt === null && draft.published_version === null) return { out: draft };
	const live = draft.published_version === null ? null : publishedOf(state, entry, locale);
	const snapshot = snapshotOf(state, entry, locale);
	if (
		publishedAt !== null &&
		live &&
		live.published_at?.getTime() === publishedAt.getTime() &&
		(snapshot?.sourceRevision ??
			(isLive(entry, locale) && entry.locales[locale] === "published" ? copyRevision(draft.version) : null)) ===
			copyRevision(draft.version) &&
		canonicalEqual(
			{ slug: live.slug, fields: live.fields, body: live.body },
			{ slug: draft.slug, fields: draft.fields, body: draft.body },
		)
	)
		return { out: live };
	const issued = publishedAt === null ? null : issueVersion(state, entry.collection);
	const status = publishedAt === null ? ("draft" as const) : ("published" as const);
	const locales = { ...entry.locales, [locale]: status };
	const { next } = withCopy(
		issued?.next ?? state,
		entry,
		locale,
		{
			published_at: publishedAt,
			published_updated_at: publishedAt === null ? null : draft.updated_at,
			published_version: issued?.version ?? null,
		},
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
	const issued = issueVersion(state, input.collection);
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
		version: issued.version,
		published_version: null,
		locales: { [input.locale]: "draft" },
		fields: input.fields ?? {},
		body: input.body as Doc | undefined,
	};
	return { out: entry, next: { ...issued.next, entries: [entry, ...state.entries] } };
}

/** 글 하나의 `locale`(생략하면 원문 언어) 작업본과, 글 전체의 폴더를 고친다. 다른 언어의 작업본은 그대로다. */
function updatedOne(state: Fixtures, input: Exclude<In<"entries", "update">, { ids: unknown }>): Step<Entry> {
	rejectInvalidUpdateVersion(input);
	const entry = found(state.entries, input.id, "글");
	const locale = input.locale ?? entry.source_locale;
	const prev = draftOf(state, entry, locale);
	if (input.expected_version !== undefined && input.expected_version !== prev.version) {
		throw new AdminClientError("CONFLICT", "다른 수정과 충돌했어요");
	}
	const { id, collection, fields, body } = prev;
	const slug = input.slug === undefined ? prev.slug : input.slug;
	rejectTakenSlug(state, { id, collection, locale, slug });
	const folder_id = input.folder_id === undefined ? entry.folder_id : input.folder_id;
	const edited = input.slug !== undefined || input.fields !== undefined || input.body !== undefined;
	if (!edited) return withCopy(state, entry, locale, {}, { folder_id });
	const live = entry.locales[locale] === "published";
	const issued = issueVersion(state, collection);
	const { out, next } = withCopy(
		issued.next,
		entry,
		locale,
		{
			slug,
			fields: input.fields ?? fields,
			body: input.body === undefined ? body : (input.body as Doc),
			updated_at: nextTime(prev),
			version: issued.version,
		},
		{ folder_id, locales: live ? { ...entry.locales, [locale]: "changed" } : entry.locales },
	);
	// 픽스처에 발행본이 따로 없으면 고치기 전의 작업본이 발행본이다.
	if (!live || snapshotOf(state, entry, locale) !== undefined) return { out, next };
	const kept = newSnapshot(prev, prev.published_at ?? prev.updated_at, prev.published_updated_at ?? prev.updated_at);
	return { out, next: { ...next, publishedSnapshots: { ...state.publishedSnapshots, ...kept } } };
}

/** 스키마의 관계 경로만 교체한다. 선택한 조건부 분기의 하위 필드도 같은 규칙을 쓴다. */
function replaceFields(
	fields: Record<string, unknown>,
	schema: Record<string, Field>,
	target: string,
	from: string,
	into: string,
): Record<string, unknown> {
	let next = fields;
	for (const [key, field] of Object.entries(schema)) {
		const value = fields[key];
		let replacement = value;
		if (field.type === "relation" && field.to === target && refers(value, from))
			replacement = swapped(value, from, into);
		else if (
			field.type === "conditional" &&
			value &&
			typeof value === "object" &&
			"option" in value &&
			"fields" in value &&
			typeof value.option === "string"
		) {
			const branch = field.options[value.option];
			if (branch && value.fields && typeof value.fields === "object") {
				const sub = replaceFields(value.fields as Record<string, unknown>, branch.fields, target, from, into);
				if (sub !== value.fields) replacement = { ...value, fields: sub };
			}
		}
		if (replacement !== value && !canonicalEqual(replacement, value)) next = { ...next, [key]: replacement };
	}
	return next;
}

/** 실제 참조가 바뀐 작업본과 발행본만 각자 버전/수정 시각을 갱신한다. 기존 미발행 수정 여부는 유지한다. */
function replacedReferences(state: Fixtures, input: In<"entries", "replaceReferences">) {
	const { from_id, into_id } = input;
	const target = found(state.entries, from_id, "글").collection;
	const updated = new Set<string>();
	let next = state;
	for (const { id, collection, locales } of state.entries) {
		const schema = next.schema.collections[collection]?.fields ?? {};
		for (const locale of Object.keys(locales)) {
			let entry = found(next.entries, id, "글");
			const draft = draftOf(next, entry, locale);
			const live = isLive(entry, locale) ? publishedOf(next, entry, locale) : null;
			const oldSnapshot = snapshotOf(next, entry, locale);
			const synced = entry.locales[locale] === "published";
			const draftFields = replaceFields(draft.fields, schema, target, from_id, into_id);
			const liveFields = live ? replaceFields(live.fields, schema, target, from_id, into_id) : null;
			const draftChanged = draftFields !== draft.fields;
			const liveChanged = live !== null && liveFields !== live.fields;
			if (!draftChanged && !liveChanged) continue;
			let revision = copyRevision(draft.version);
			if (draftChanged) {
				const issued = issueVersion(next, collection);
				revision = copyRevision(issued.version);
				const locales = synced && !liveChanged ? { ...entry.locales, [locale]: "changed" as const } : entry.locales;
				next = withCopy(
					issued.next,
					entry,
					locale,
					{ fields: draftFields, version: issued.version, updated_at: nextTime(draft) },
					{ locales },
				).next;
				entry = found(next.entries, id, "글");
			}
			if (live && liveChanged && liveFields && live.published_at) {
				const issued = issueVersion(next, collection);
				const updated_at = nextTime(live);
				const sourceRevision =
					synced && draftChanged
						? revision
						: (oldSnapshot?.sourceRevision ?? (synced ? copyRevision(draft.version) : null));
				const rest = withoutSnapshot(next, entry, locale);
				const snap = newSnapshot({ ...live, fields: liveFields }, live.published_at, updated_at, sourceRevision);
				next = withCopy(issued.next, entry, locale, {
					published_version: issued.version,
					published_updated_at: updated_at,
				}).next;
				next = { ...next, publishedSnapshots: { ...rest, ...snap } };
			} else if (live && draftChanged && !oldSnapshot && live.published_at) {
				const snap = newSnapshot(live, live.published_at, live.updated_at, synced ? copyRevision(draft.version) : null);
				next = { ...next, publishedSnapshots: { ...next.publishedSnapshots, ...snap } };
			}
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
		rejectInvalidUpdateVersion(input);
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
