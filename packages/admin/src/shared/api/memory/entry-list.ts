import type { CoreEntry as Entry, CoreEntryList as EntryList, EntryListInput } from "../../../data/types.ts";
import { filterEntries } from "../../../fixtures/query.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { draftOf, isLive, publishedOf } from "./entry-copy.ts";
import { isEmpty } from "./publish-check.ts";
import { byId, paged } from "./store.ts";

// `entries.list`의 메모리 작업. `fallback` · `publication`(`untranslated` 포함) · `where` · `sort`/`order`는 core 계약을 따른다.

/** `entry`에서 고정 열 또는 컬렉션 필드 값을 읽는다. */
function fieldValue(entry: Entry, key: string): unknown {
	if (key === "slug") return entry.slug;
	if (key === "created_at") return entry.created_at;
	if (key === "updated_at") return entry.updated_at;
	if (key === "published_at") return entry.published_at;
	return entry.fields[key];
}

/** `where`의 필드 조건 하나와 일치하는지. */
function matchesWhere(
	entry: Entry,
	key: string,
	cond: NonNullable<NonNullable<EntryListInput["where"]>[string]>,
): boolean {
	const raw = fieldValue(entry, key);
	if (cond.empty !== undefined && isEmpty(raw) !== cond.empty) return false;
	if (cond.eq !== undefined && String(raw) !== String(cond.eq)) return false;
	if (cond.in !== undefined) {
		const needles = cond.in.map(String);
		if (Array.isArray(raw)) {
			if (!raw.some((item) => needles.includes(String(item)))) return false;
		} else if (!needles.includes(String(raw))) {
			return false;
		}
	}
	if (cond.from !== undefined || cond.to !== undefined) {
		const num = raw instanceof Date ? raw.getTime() : typeof raw === "number" ? raw : Date.parse(String(raw ?? ""));
		if (Number.isNaN(num)) return false;
		const from =
			cond.from === undefined ? undefined : typeof cond.from === "number" ? cond.from : Date.parse(cond.from);
		const to = cond.to === undefined ? undefined : typeof cond.to === "number" ? cond.to : Date.parse(cond.to);
		if (from !== undefined && num < from) return false;
		if (to !== undefined && num > to) return false;
	}
	return true;
}

/** 정렬 비교: 빈 값은 오름·내림차순 모두 마지막에 둔다(`ENT-READ-23`). 값이 같으면 0이다. */
function compareEntries(a: Entry, b: Entry, sort: string, order: "asc" | "desc"): number {
	const av = fieldValue(a, sort);
	const bv = fieldValue(b, sort);
	const ae = isEmpty(av);
	const be = isEmpty(bv);
	if (ae && be) return 0;
	if (ae) return 1;
	if (be) return -1;
	let diff = 0;
	if (av instanceof Date && bv instanceof Date) diff = av.getTime() - bv.getTime();
	else if (typeof av === "number" && typeof bv === "number") diff = av - bv;
	else if (typeof av === "boolean" && typeof bv === "boolean") diff = Number(av) - Number(bv);
	else diff = String(av).localeCompare(String(bv), "ko");
	return order === "asc" ? diff : -diff;
}

/** 선택 언어와 원문 대체(`fallback`)에 따른 행 상태. */
function rowStatus(
	entry: Entry,
	input: EntryListInput | undefined,
): "draft" | "published" | "changed" | "untranslated" {
	const target = input?.locale ?? entry.source_locale;
	const state = entry.locales[target];
	if (state !== undefined) return state;
	return input?.fallback ? "untranslated" : "draft";
}

/** 글마다 읽을 한 언어의 작업본: 고른 언어가 있으면 그 언어, 없거나 고르지 않았으면 원문 언어다. */
function projected(state: Fixtures, entry: Entry, input: EntryListInput | undefined): Entry {
	const locale =
		input?.locale !== undefined && Object.hasOwn(entry.locales, input.locale) ? input.locale : entry.source_locale;
	return input?.draft !== true && isLive(entry, locale)
		? publishedOf(state, entry, locale)
		: draftOf(state, entry, locale);
}

/** 조건에 맞는 글을 정렬해(기본은 최근에 고친 순, 값이 같으면 `id` 순) 한 쪽으로 자른다. */
export function listEntries(state: Fixtures, input: EntryListInput | undefined): EntryList {
	const rows = state.entries.map((entry) => projected(state, entry, input));
	const base = filterEntries(rows, {
		collection: input?.collection,
		locale: input?.fallback ? undefined : input?.locale,
		folder: input?.folder_id,
		q: input?.search,
		schema: state.schema,
	});
	const where = input?.where ? Object.entries(input.where) : [];
	const filtered = base
		// core처럼 `draft: true`가 아니면 발행본이 있는 글만 센다.
		.filter((entry) => input?.draft === true || ["published", "changed"].includes(rowStatus(entry, input)))
		.filter((entry) => input?.publication === undefined || input.publication.includes(rowStatus(entry, input)))
		.filter((entry) => where.every(([key, cond]) => matchesWhere(entry, key, cond)));
	const { sort = "updated_at", order = "desc" } = input ?? {};
	return paged(
		filtered.sort((a, b) => compareEntries(a, b, sort, order) || byId(a, b)),
		input,
	);
}
