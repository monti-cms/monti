import type { CoreEntry as Entry } from "../../../data/types.ts";
import type { EntryCopy, PublishedSnapshot } from "../../../fixtures/builders.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { copyRevision, currentVersion } from "./entry-version.ts";
import { replaced, type Step } from "./store.ts";

// 글 하나가 언어마다 갖는 작업본과 발행본. 원문 언어의 작업본은 `entries`의 글 그 자체이고, 번역 언어의 작업본은 `translations`에
// 있다. 픽스처가 작업본을 두지 않은 번역 언어는 원문의 값을 보이다가, 그 글을 처음 고칠 때 제 작업본을 갖는다.

const snapshotKey = (id: string, locale: string) => `${id}:${locale}`;

/** `locale`에 발행본이 있는지. */
export const isLive = (entry: Entry, locale: string): boolean =>
	entry.locales[locale] === "published" || entry.locales[locale] === "changed";

/** 작업본을 고친 시각: 지금이되 이전 시각보다 적어도 1ms 뒤다. */
export const nextTime = (copy: EntryCopy): Date => new Date(Math.max(Date.now(), copy.updated_at.getTime() + 1));

/** 글의 `locale` 작업본. 글에 없는 언어면 `NOT_FOUND`. */
export function draftOf(state: Fixtures, entry: Entry, locale: string): Entry {
	if (!Object.hasOwn(entry.locales, locale)) {
		throw new AdminClientError("NOT_FOUND", `글에 없는 언어다: ${locale}`);
	}
	const copy = locale === entry.source_locale ? entry : state.translations[entry.id]?.[locale];
	const snapshot = snapshotOf(state, entry, locale);
	const published_at = snapshot?.published_at ?? copy?.published_at ?? entry.published_at;
	const published_updated_at =
		snapshot?.updated_at ?? copy?.published_updated_at ?? copy?.updated_at ?? entry.updated_at;
	const version = currentVersion(state, entry.collection, copy?.version ?? entry.version);
	const published = copy?.published_version;
	return {
		...entry,
		...copy,
		locale,
		version,
		published_version: isLive(entry, locale) && published ? currentVersion(state, entry.collection, published) : null,
		published_at: isLive(entry, locale) ? (published_at ?? entry.updated_at) : null,
		published_updated_at: isLive(entry, locale) ? published_updated_at : null,
	};
}

/** 모든 번역 언어의 작업본. 제 작업본이 없던 언어는 지금 보이는 값으로 만든다. */
export function translationsOf(state: Fixtures, entry: Entry): Record<string, EntryCopy> {
	const locales = Object.keys(entry.locales).filter((locale) => locale !== entry.source_locale);
	return Object.fromEntries(locales.map((locale) => [locale, copyFrom(draftOf(state, entry, locale))]));
}

/** 글에서 언어마다 따로 갖는 값만 고른 것. */
export function copyFrom(entry: Entry): EntryCopy {
	const { slug, fields, body, published_at, published_updated_at, created_at, updated_at, version, published_version } =
		entry;
	return { slug, fields, body, published_at, published_updated_at, created_at, updated_at, version, published_version };
}

/**
 * 글의 `locale` 작업본에 `copy`를, 글 전체에 `shared`를 덮어쓴 픽스처와 그 언어의 글. 다른 언어의 작업본은 그대로 남는다.
 * `shared.locales`로 `locale`을 새로 더할 수 있다.
 */
export function withCopy(
	state: Fixtures,
	entry: Entry,
	locale: string,
	copy: Partial<EntryCopy>,
	shared: Partial<Pick<Entry, "folder_id" | "locales">> = {},
): Required<Pick<Step<Entry>, "out" | "next">> {
	const isSource = locale === entry.source_locale;
	const written = { ...entry, ...shared, ...(isSource ? copy : {}) };
	const drafts = translationsOf(state, entry);
	const translations = isSource ? drafts : { ...drafts, [locale]: { ...drafts[locale], ...copy } };
	const next = {
		...state,
		entries: replaced(state.entries, entry.id, () => written),
		translations: { ...state.translations, [entry.id]: translations },
	};
	return { out: draftOf(next, written, locale), next };
}

/** 글의 `locale` 발행본 스냅샷. 글 id만 적은 키는 원문 언어의 것이다. */
export function snapshotOf(state: Fixtures, entry: Entry, locale: string): PublishedSnapshot | undefined {
	const own = state.publishedSnapshots[snapshotKey(entry.id, locale)];
	return own ?? (locale === entry.source_locale ? state.publishedSnapshots[entry.id] : undefined);
}

/** 글의 `locale` 발행본만 뺀 스냅샷들. */
export function withoutSnapshot(state: Fixtures, entry: Entry, locale: string): Fixtures["publishedSnapshots"] {
	const rest = { ...state.publishedSnapshots };
	delete rest[snapshotKey(entry.id, locale)];
	if (locale === entry.source_locale) delete rest[entry.id];
	return rest;
}

/** 한 언어의 작업본 `draft`를 그대로 옮긴 발행본 스냅샷 하나. */
export function newSnapshot(
	draft: Entry,
	published_at: Date,
	updated_at = draft.updated_at,
	sourceRevision: string | null = copyRevision(draft.version),
): Fixtures["publishedSnapshots"] {
	const { slug, fields, body = null } = draft;
	return {
		[snapshotKey(draft.id, draft.locale)]: structuredClone({
			slug,
			fields,
			body,
			published_at,
			updated_at,
			sourceRevision,
		}),
	};
}

/** 글의 `locale` 발행본. 발행하지 않은 언어면 `NOT_FOUND`이고, 픽스처에 스냅샷이 없으면 작업본과 같다고 본다. */
export function publishedOf(state: Fixtures, entry: Entry, locale: string): Entry {
	if (!isLive(entry, locale)) throw new AdminClientError("NOT_FOUND", `발행본이 없다: ${entry.id}`);
	const draft = draftOf(state, entry, locale);
	const snapshot = snapshotOf(state, entry, locale);
	if (draft.published_version === null) throw new Error("메모리 공개본의 사본 버전이 필요하다");
	const live = { ...draft, version: draft.published_version };
	if (snapshot === undefined) return { ...live, updated_at: draft.published_updated_at ?? draft.updated_at };
	const { body, sourceRevision: _sourceRevision, ...rest } = structuredClone(snapshot);
	return { ...live, ...rest, published_updated_at: rest.updated_at, body: body ?? undefined };
}

/** 컬렉션에서 `locale` 작업본들이 쓰는 슬러그. 글 `exceptId`의 것은 뺀다. */
export function draftSlugs(state: Fixtures, collection: string, locale: string, exceptId?: string): Set<string | null> {
	const others = state.entries.filter(
		(entry) => entry.collection === collection && entry.id !== exceptId && Object.hasOwn(entry.locales, locale),
	);
	return new Set(others.map((entry) => draftOf(state, entry, locale).slug));
}

/** 같은 컬렉션 · 언어의 다른 작업본이 쓰는 슬러그면 거절한다. 빈 슬러그는 겹치지 않는다. */
export function rejectTakenSlug(
	state: Fixtures,
	owner: { id?: string; collection: string; locale: string; slug?: string | null },
): void {
	if (!owner.slug || !draftSlugs(state, owner.collection, owner.locale, owner.id).has(owner.slug)) return;
	throw new AdminClientError("CONFLICT", `이미 쓰고 있는 슬러그다: ${owner.slug}`);
}
