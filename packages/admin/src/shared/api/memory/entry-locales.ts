import type { Doc } from "../../../data/types.ts";
import { AdminClientError } from "../client.ts";
import {
	copyFrom,
	draftOf,
	newSnapshot,
	rejectTakenSlug,
	snapshotOf,
	translationsOf,
	withCopy,
	withoutSnapshot,
} from "./entry-copy.ts";
import { issueVersion } from "./entry-version.ts";
import { found, type Handlers, omit, replaced } from "./store.ts";

// `entries`의 언어 작업: 더하기 · 빼기 · 원문 언어 바꾸기.

type EntryHandlers = Handlers<"entries">;

/** 글에 아직 없는 언어의 초안을 더한다. 슬러그를 생략하면 원문의 것을 쓰고, 필드와 본문을 생략하면 비운다. */
export const addLocale: EntryHandlers["addLocale"] = (state, input) => {
	const { id, locale } = input;
	if (!state.schema.locales.includes(locale)) {
		throw new AdminClientError("BAD_REQUEST", `스키마에 없는 언어다: ${locale}`);
	}
	const entry = found(state.entries, id, "글");
	if (Object.hasOwn(entry.locales, locale)) {
		throw new AdminClientError("CONFLICT", `글에 이미 있는 언어다: ${locale}`);
	}
	const { collection } = entry;
	const slug = input.slug === undefined ? entry.slug : input.slug;
	rejectTakenSlug(state, { id, collection, locale, slug });
	const now = new Date();
	const issued = issueVersion(state, collection);
	const emptyBody = state.schema.collections[collection]?.body ? { blocks: [] } : undefined;
	const copy = {
		slug,
		fields: input.fields ?? {},
		body: (input.body as Doc | undefined) ?? emptyBody,
		published_at: null,
		published_updated_at: null,
		created_at: now,
		updated_at: now,
		version: issued.version,
		published_version: null,
	};
	return withCopy(issued.next, entry, locale, copy, { locales: { ...entry.locales, [locale]: "draft" } });
};

/** 번역 언어를 작업본 · 발행본 · 확인 기록과 함께 지운다. 원문 언어는 지울 수 없다. */
export const removeLocale: EntryHandlers["removeLocale"] = (state, { id, locale }) => {
	const entry = found(state.entries, id, "글");
	if (locale === entry.source_locale) throw new AdminClientError("BAD_REQUEST", "원문 언어는 지울 수 없다");
	draftOf(state, entry, locale);
	const next = {
		...state,
		entries: replaced(state.entries, id, () => ({ ...entry, locales: omit(entry.locales, locale) })),
		translations: { ...state.translations, [id]: omit(state.translations[id] ?? {}, locale) },
		publishedSnapshots: withoutSnapshot(state, entry, locale),
		translationSeen: { ...state.translationSeen, [id]: omit(state.translationSeen[id] ?? {}, locale) },
	};
	return { out: { id, locale }, next };
};

/**
 * 글에 있는 언어를 원문 언어로 삼고 그 글의 확인 기록을 모두 비운다. 언어마다의 작업본과 고친 시각은 그대로다. 이미 원문
 * 언어면 확인 기록도 두고 그대로 돌려준다.
 */
export const setSourceLocale: EntryHandlers["setSourceLocale"] = (state, { id, locale }) => {
	const entry = found(state.entries, id, "글");
	const chosen = draftOf(state, entry, locale);
	const previous = entry.source_locale;
	if (locale === previous) return { out: entry };
	const out = { ...chosen, source_locale: locale };
	const translations = { ...omit(translationsOf(state, entry), locale), [previous]: copyFrom(entry) };
	// 글 id만 적은 발행본은 이전 원문 언어의 것이므로 그 언어의 키로 옮긴다.
	const snapshot = snapshotOf(state, entry, previous);
	const kept =
		snapshot &&
		newSnapshot(
			{ ...entry, ...snapshot, body: snapshot.body ?? undefined },
			snapshot.published_at,
			snapshot.updated_at,
			snapshot.sourceRevision === undefined ? undefined : snapshot.sourceRevision,
		);
	const next = {
		...state,
		entries: replaced(state.entries, id, () => out),
		translations: { ...state.translations, [id]: translations },
		publishedSnapshots: { ...withoutSnapshot(state, entry, previous), ...kept },
		translationSeen: omit(state.translationSeen, id),
	};
	return { out, next };
};
