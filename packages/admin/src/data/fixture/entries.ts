import type { Block, Doc, FieldWhere, PublicationState } from "@monti-cms/core";
import type { Collection, Core, Entry, EntryListInput, In, Out } from "../types.ts";
import type { FixtureContext } from "./context.ts";
import type { Copy, EntryRow, FixtureState, LocaleCopies } from "./state.ts";
import { checkSearch, contains, copyOf, fail, nextTime, paged, rejectStale, sortRows } from "./util.ts";

type Status = "draft" | "published";
type EntriesOut<A extends keyof Core["entries"] & string> = Out<"entries", A>;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** 한 언어의 발행 상태(core `publicationIn`): 발행본이 없으면 draft, 작업본이 그 뒤에 고쳐졌으면 changed. */
function publicationOf(copies: LocaleCopies): PublicationState {
	if (copies.published === undefined) return "draft";
	return copies.draft.updated_at.getTime() > copies.published.updated_at.getTime() ? "changed" : "published";
}

/** 글의 언어별 발행 상태. 발행본을 읽을 때는 발행된 언어만 `"published"`로 보인다. */
function localesOf(row: EntryRow, status: Status): Record<string, PublicationState> {
	const out: Record<string, PublicationState> = {};
	for (const [locale, copies] of row.locales) {
		if (status === "draft") out[locale] = publicationOf(copies);
		else if (copies.published !== undefined) out[locale] = "published";
	}
	return out;
}

function copyIn(row: EntryRow, locale: string, status: Status): Copy | undefined {
	const copies = row.locales.get(locale);
	return status === "draft" ? copies?.draft : copies?.published;
}

/** 한 언어·상태의 글(core `Entry`). 그 언어나 상태가 없으면 undefined. */
function entryOf(row: EntryRow, locale: string, status: Status): Entry | undefined {
	const copy = copyIn(row, locale, status);
	if (copy === undefined) return undefined;
	return copyOf({
		id: row.id,
		collection: row.collection,
		locale,
		source_locale: row.source_locale,
		folder_id: row.folder_id,
		slug: copy.slug,
		published_at: row.locales.get(locale)?.published_at ?? null,
		created_at: copy.created_at,
		updated_at: copy.updated_at,
		fields: copy.fields,
		...(copy.body === undefined ? {} : { body: copy.body }),
		locales: localesOf(row, status),
	});
}

function collectionOf(state: FixtureState, name: string): Collection {
	if (!Object.hasOwn(state.schema.collections, name)) fail("BAD_REQUEST", `컬렉션이 없다: ${name}`);
	return state.schema.collections[name];
}

/** 활성 글. 없거나 휴지통에 있으면 `NOT_FOUND`. */
function activeRow(state: FixtureState, id: string): EntryRow {
	const row = state.entries.get(id);
	if (row === undefined || row.trashed_at !== null) fail("NOT_FOUND", "글을 찾을 수 없다");
	return row;
}

function localeOf(row: EntryRow, locale: string | undefined): LocaleCopies {
	const copies = row.locales.get(locale ?? row.source_locale);
	if (copies === undefined) fail("NOT_FOUND", "글을 찾을 수 없다");
	return copies;
}

// ---- 목록의 조건 (core list-input.ts · list-filters.ts) ----

type ValueKind = "text" | "number" | "boolean" | "timestamp" | "uuid";
interface Target {
	read: (row: EntryRow, copies: LocaleCopies, copy: Copy) => unknown;
	value: ValueKind;
	many: boolean;
}

const FIXED: Record<string, Target> = {
	slug: { read: (_r, _c, copy) => copy.slug, value: "text", many: false },
	created_at: { read: (_r, _c, copy) => copy.created_at, value: "timestamp", many: false },
	updated_at: { read: (_r, _c, copy) => copy.updated_at, value: "timestamp", many: false },
	published_at: { read: (_r, copies) => copies.published_at, value: "timestamp", many: false },
};

const SCALAR: Record<string, ValueKind> = { text: "text", number: "number", boolean: "boolean", date: "timestamp" };

function targetOf(scope: Collection | undefined, key: string): Target {
	if (Object.hasOwn(FIXED, key)) return FIXED[key];
	if (scope === undefined) fail("BAD_REQUEST", `컬렉션 필드는 \`collection\`과 함께 지정해야 한다: ${key}`);
	if (!Object.hasOwn(scope.fields, key)) fail("BAD_REQUEST", `컬렉션에 없는 필드다: ${key}`);
	const field = scope.fields[key];
	const read: Target["read"] = (_r, _c, copy) => copy.fields[key];
	if (field.type === "conditional") fail("BAD_REQUEST", `조건부 필드로는 거르거나 정렬할 수 없다: ${key}`);
	if (field.type === "select") return { read, value: "text", many: field.many === true };
	if (field.type === "media" || field.type === "relation") return { read, value: "uuid", many: field.many === true };
	return { read, value: SCALAR[field.type], many: false };
}

/** 조건 값을 대상 값의 종류로: 바꿀 수 없으면 `BAD_REQUEST`. */
function normalized(kind: ValueKind, key: string, value: unknown): string | number | boolean {
	if (kind === "timestamp") {
		const time = new Date(value as string).getTime();
		if (Number.isNaN(time)) fail("BAD_REQUEST", `필드에 맞지 않는 조건 값이다: ${key}`);
		return time;
	}
	if (kind === "number") {
		const number = Number(value);
		if (value === "" || !Number.isFinite(number)) fail("BAD_REQUEST", `필드에 맞지 않는 조건 값이다: ${key}`);
		return number;
	}
	if (kind === "boolean") {
		if (value === true || value === "true") return true;
		if (value === false || value === "false") return false;
		fail("BAD_REQUEST", `필드에 맞지 않는 조건 값이다: ${key}`);
	}
	return String(value);
}

const isEmpty = (value: unknown) =>
	value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

type Test = (row: EntryRow, copies: LocaleCopies, copy: Copy) => boolean;

/** 필드 하나에 건 조건(eq · in · from · to · empty, 모두 만족). 다건 필드의 eq와 숫자·날짜가 아닌 from/to는 거절한다. */
function whereTest(scope: Collection | undefined, key: string, where: FieldWhere): Test {
	const target = targetOf(scope, key);
	const values = Object.values(where).filter((value) => value !== undefined);
	if (values.length === 0) fail("BAD_REQUEST", "조건에 연산자가 하나는 있어야 한다");
	if (where.eq !== undefined && target.many) fail("BAD_REQUEST", `여러 값 필드에는 \`eq\`를 쓸 수 없다: ${key}`);
	const ranged = target.value === "number" || target.value === "timestamp";
	if ((where.from !== undefined || where.to !== undefined) && !ranged) {
		fail("BAD_REQUEST", `숫자·날짜 필드에만 \`from\`/\`to\`를 쓸 수 있다: ${key}`);
	}
	const norm = (value: unknown) => normalized(target.value, key, value);
	const eq = where.eq === undefined ? undefined : norm(where.eq);
	const among = where.in?.map(norm);
	const from = where.from === undefined ? undefined : norm(where.from);
	const to = where.to === undefined ? undefined : norm(where.to);
	return (row, copies, copy) => {
		const raw = target.read(row, copies, copy);
		const present = (Array.isArray(raw) ? raw : isEmpty(raw) ? [] : [raw]).map((value) =>
			normalized(target.value, key, value instanceof Date ? value.toISOString() : value),
		);
		if (where.empty !== undefined && isEmpty(raw) !== where.empty) return false;
		if (eq !== undefined && present[0] !== eq) return false;
		if (among !== undefined && !present.some((value) => among.includes(value))) return false;
		if (from !== undefined && !(present.length > 0 && present[0] >= from)) return false;
		if (to !== undefined && !(present.length > 0 && present[0] <= to)) return false;
		return true;
	};
}

/** 블록의 직접 `content` 글자를 이어 붙인 것들(자식 블록을 따라 내려간다). `attrs`는 찾지 않는다. */
function blockTexts(blocks: Block[]): string[] {
	return blocks.flatMap((block) => [
		(block.content ?? []).map((node) => (node.type === "text" ? node.text : "")).join(""),
		...blockTexts(block.children ?? []),
	]);
}

/** 검색할 곳(core `searchPlaces`): 생략하면 슬러그, 최상위 text 필드, 본문. `search_in`은 그 가운데 고른 것. */
function searchTest(state: FixtureState, scope: Collection | undefined, input: EntryListInput): Test | undefined {
	const { search } = input;
	if (input.search_in !== undefined) {
		if (search === undefined) fail("BAD_REQUEST", "`search_in`은 `search`와 함께 지정해야 한다");
		for (const key of input.search_in) {
			if (key === "slug") continue;
			if (key === "body") {
				if (scope !== undefined && scope.body !== true) fail("BAD_REQUEST", "이 컬렉션은 본문을 쓰지 않는다");
				continue;
			}
			if (scope === undefined) fail("BAD_REQUEST", `컬렉션 필드는 \`collection\`과 함께 지정해야 한다: ${key}`);
			if (!Object.hasOwn(scope.fields, key) || scope.fields[key].type !== "text") {
				fail("BAD_REQUEST", `검색할 수 없는 필드다: ${key}`);
			}
		}
	}
	if (search === undefined) return undefined;
	return (row, _copies, copy) => {
		const collection = state.schema.collections[row.collection];
		const texts = Object.keys(collection.fields).filter((key) => collection.fields[key].type === "text");
		const wanted = input.search_in;
		const columns = wanted === undefined ? ["slug", ...texts] : wanted.filter((key) => key !== "body");
		const body = (wanted === undefined || wanted.includes("body")) && collection.body === true;
		const values = columns.map((key) => (key === "slug" ? copy.slug : copy.fields[key]));
		if (body) values.push(...blockTexts(copy.body?.blocks ?? []));
		return values.some((value) => contains(value, search));
	};
}

function relationTest(state: FixtureState, relation: { field: string; id: string }): Test {
	return (row, _copies, copy) => {
		const field = state.schema.collections[row.collection].fields[relation.field];
		if (field?.type !== "relation") return false;
		const value = copy.fields[relation.field];
		return Array.isArray(value) ? value.includes(relation.id) : value === relation.id;
	};
}

function listEntries({ state }: FixtureContext, input: EntryListInput = {}) {
	const status: Status = input.status ?? "published";
	const scope = input.collection === undefined ? undefined : collectionOf(state, input.collection);
	checkSearch(input.search);
	const tests: Test[] = Object.entries(input.where ?? {}).map(([key, where]) => whereTest(scope, key, where));
	const search = searchTest(state, scope, input);
	if (search !== undefined) tests.push(search);
	if (input.relation !== undefined) tests.push(relationTest(state, input.relation));
	const sort = targetOf(scope, input.sort ?? "updated_at");
	if (sort.many || sort.value === "uuid") fail("BAD_REQUEST", `정렬할 수 없는 필드다: ${input.sort}`);
	const matched: { id: string; row: EntryRow; copies: LocaleCopies; copy: Copy }[] = [];
	for (const row of state.entries.values()) {
		if (row.trashed_at !== null) continue;
		if (input.collection !== undefined && row.collection !== input.collection) continue;
		if (input.folder_id !== undefined && row.folder_id !== input.folder_id) continue;
		const copies = row.locales.get(input.locale ?? row.source_locale);
		const copy = status === "draft" ? copies?.draft : copies?.published;
		if (copies === undefined || copy === undefined) continue;
		const state_ = status === "draft" ? publicationOf(copies) : "published";
		if (input.publication !== undefined && !input.publication.includes(state_)) continue;
		if (tests.every((test) => test(row, copies, copy))) matched.push({ id: row.id, row, copies, copy });
	}
	const sorted = sortRows(matched, (hit) => sort.read(hit.row, hit.copies, hit.copy), input.order);
	const page = paged(sorted, input);
	return {
		items: page.items.map((hit) => entryOf(hit.row, input.locale ?? hit.row.source_locale, status) as Entry),
		total: page.total,
	};
}

// ---- 쓰기 ----

function rejectLocale(state: FixtureState, locale: string): void {
	if (!state.schema.locales.includes(locale)) fail("BAD_REQUEST", `사이트에 없는 언어다: ${locale}`);
}

function rejectSlug(state: FixtureState, row: { id: string; collection: string }, locale: string, slug: unknown) {
	if (slug === null || slug === undefined) return;
	if (typeof slug !== "string" || !SLUG.test(slug)) fail("BAD_REQUEST", "슬러그 모양이 아니다");
	for (const other of state.entries.values()) {
		if (other.id === row.id || other.trashed_at !== null || other.collection !== row.collection) continue;
		if (other.locales.get(locale)?.draft.slug === slug) {
			fail("CONFLICT", "같은 컬렉션과 언어의 다른 글이 이 슬러그를 쓴다");
		}
	}
}

function rejectFolder(state: FixtureState, collection: string, folderId: string | null | undefined): void {
	if (folderId === null || folderId === undefined) return;
	const folder = state.folders.get(folderId);
	if (folder === undefined || folder.trashed_at !== null || folder.scope !== collection) {
		fail("BAD_REQUEST", "이 컬렉션의 활성 폴더가 아니다");
	}
}

/** 받은 필드 값과 본문. 본문이 없는 컬렉션에 본문을 주면 거절한다. */
function dataOf(collection: Collection, input: { fields?: Record<string, unknown>; body?: unknown }) {
	if (input.body !== undefined && collection.body !== true) fail("BAD_REQUEST", "이 컬렉션은 본문을 쓰지 않는다");
	for (const key of Object.keys(input.fields ?? {})) {
		if (!Object.hasOwn(collection.fields, key)) fail("BAD_REQUEST", "필드가 컬렉션과 맞지 않는다");
	}
	return {
		fields: copyOf(input.fields ?? {}),
		...(input.body === undefined ? {} : { body: copyOf(input.body as Doc) }),
	};
}

function createEntry({ state, now, newId }: FixtureContext, input: In<"entries", "create">): Entry {
	const collection = collectionOf(state, input.collection);
	rejectLocale(state, input.locale);
	const row: EntryRow = {
		id: newId(),
		collection: input.collection,
		source_locale: input.locale,
		folder_id: input.folder_id ?? null,
		trashed_at: null,
		locales: new Map(),
	};
	rejectFolder(state, input.collection, row.folder_id);
	rejectSlug(state, row, input.locale, input.slug);
	const time = now();
	const draft: Copy = { slug: input.slug ?? null, ...dataOf(collection, input), created_at: time, updated_at: time };
	row.locales.set(input.locale, { draft, published_at: null });
	state.entries.set(row.id, row);
	return entryOf(row, input.locale, "draft") as Entry;
}

function updateEntries(context: FixtureContext, input: In<"entries", "update">): EntriesOut<"update"> {
	const { state, now } = context;
	if ("ids" in input) {
		const rows = input.ids.map((id) => state.entries.get(id));
		if (rows.some((row) => row === undefined || row.trashed_at !== null)) {
			fail("NOT_FOUND", "활성 글이 아닌 `id`가 있다");
		}
		for (const row of rows as EntryRow[]) rejectFolder(state, row.collection, input.folder_id);
		for (const row of rows as EntryRow[]) row.folder_id = input.folder_id;
		return input.ids.map((id) => ({ id, folder_id: input.folder_id }));
	}
	const row = activeRow(state, input.id);
	const locale = input.locale ?? row.source_locale;
	const copies = localeOf(row, locale);
	rejectStale(input.expected_updated_at, copies.draft.updated_at);
	if (input.folder_id !== undefined) {
		rejectFolder(state, row.collection, input.folder_id);
		row.folder_id = input.folder_id;
	}
	const touchesData = input.fields !== undefined || input.body !== undefined;
	if (input.slug !== undefined) rejectSlug(state, row, locale, input.slug);
	if (touchesData) Object.assign(copies.draft, { body: undefined }, dataOf(collectionOf(state, row.collection), input));
	if (input.slug !== undefined) copies.draft.slug = input.slug;
	if (touchesData || input.slug !== undefined) copies.draft.updated_at = nextTime(now(), copies.draft.updated_at);
	if (copies.draft.body === undefined) delete copies.draft.body;
	return entryOf(row, locale, "draft") as Entry;
}

/** 필수 필드가 비었는지(조건부 필드의 하위 필드는 보지 않는다). */
function emptyRequired(collection: Collection, fields: Record<string, unknown>): string[] {
	return Object.entries(collection.fields)
		.filter(([key, field]) => field.required === true && isEmpty(fields[key]))
		.map(([key]) => `fields.${key}`);
}

function publishEntry({ state, now }: FixtureContext, input: In<"entries", "publish">): Entry {
	const row = activeRow(state, input.id);
	const locale = input.locale ?? row.source_locale;
	const copies = localeOf(row, locale);
	if (copies.draft.slug === null) fail("BAD_REQUEST", "슬러그가 비어 있어 발행할 수 없다");
	const empty = emptyRequired(collectionOf(state, row.collection), copies.draft.fields);
	if (empty.length > 0) fail("BAD_REQUEST", `필수 필드가 비어 있다: ${empty.join(", ")}`);
	copies.published = copyOf(copies.draft);
	copies.published_at =
		input.published_at === undefined ? (copies.published_at ?? now()) : new Date(input.published_at);
	return entryOf(row, locale, "published") as Entry;
}

function unpublishEntry({ state }: FixtureContext, input: In<"entries", "unpublish">): Entry {
	const row = activeRow(state, input.id);
	const locale = input.locale ?? row.source_locale;
	const copies = localeOf(row, locale);
	copies.published = undefined;
	copies.published_at = null;
	return entryOf(row, locale, "draft") as Entry;
}

function addLocale({ state, now }: FixtureContext, input: In<"entries", "addLocale">): Entry {
	const row = activeRow(state, input.id);
	rejectLocale(state, input.locale);
	if (row.locales.has(input.locale)) fail("CONFLICT", "글에 이미 이 언어가 있다");
	rejectSlug(state, row, input.locale, input.slug);
	const time = now();
	const data = dataOf(collectionOf(state, row.collection), input);
	row.locales.set(input.locale, {
		draft: { slug: input.slug ?? null, ...data, created_at: time, updated_at: time },
		published_at: null,
	});
	return entryOf(row, input.locale, "draft") as Entry;
}

function removeLocale({ state }: FixtureContext, input: In<"entries", "removeLocale">) {
	const row = activeRow(state, input.id);
	if (input.locale === row.source_locale) fail("BAD_REQUEST", "원문 언어는 지울 수 없다");
	if (!row.locales.delete(input.locale)) fail("NOT_FOUND", "글에 이 언어가 없다");
	state.seen.delete(`${row.id}:${input.locale}`);
	return { id: row.id, locale: input.locale };
}

function setSourceLocale({ state }: FixtureContext, input: In<"entries", "setSourceLocale">): Entry {
	const row = activeRow(state, input.id);
	localeOf(row, input.locale);
	if (row.source_locale !== input.locale) {
		row.source_locale = input.locale;
		for (const locale of row.locales.keys()) state.seen.delete(`${row.id}:${locale}`);
	}
	return entryOf(row, input.locale, "draft") as Entry;
}

function duplicateEntry(context: FixtureContext, input: In<"entries", "duplicate">): Entry {
	const source = activeRow(context.state, input.id);
	const draft = localeOf(source, source.source_locale).draft;
	const free = (base: string) => {
		const taken = new Set(
			[...context.state.entries.values()]
				.filter((row) => row.collection === source.collection && row.trashed_at === null)
				.map((row) => row.locales.get(source.source_locale)?.draft.slug),
		);
		let slug = base;
		for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
		return slug;
	};
	return createEntry(context, {
		collection: source.collection,
		locale: source.source_locale,
		slug: input.slug === undefined ? (draft.slug === null ? null : free(`${draft.slug}-copy`)) : input.slug,
		folder_id: source.folder_id,
		fields: draft.fields,
		body: draft.body,
	});
}

/** `from_id`를 가리키던 관계를 `into_id`로 바꾼다(작업본만). */
function replaceReferences(
	{ state, now }: FixtureContext,
	input: In<"entries", "replaceReferences">,
): EntriesOut<"replaceReferences"> {
	const from = state.entries.get(input.from_id);
	const into = state.entries.get(input.into_id);
	if (from === undefined || into === undefined || into.trashed_at !== null) {
		fail("NOT_FOUND", "`from_id`와 `into_id`는 글이어야 하고 `into_id`는 활성 글이어야 한다");
	}
	if (from.collection !== into.collection || from.id === into.id) {
		fail("BAD_REQUEST", "`from_id`와 `into_id`는 한 컬렉션의 서로 다른 두 글이어야 한다");
	}
	const swap = (value: unknown) => (value === from.id ? into.id : value);
	const updated = new Set<string>();
	for (const row of state.entries.values()) {
		const relations = Object.entries(state.schema.collections[row.collection].fields)
			.filter(([, field]) => field.type === "relation" && field.to === from.collection)
			.map(([key]) => key);
		for (const copies of row.locales.values()) {
			const fields = copies.draft.fields;
			const before = JSON.stringify(fields);
			for (const key of relations) {
				fields[key] = Array.isArray(fields[key]) ? [...new Set(fields[key].map(swap))] : swap(fields[key]);
			}
			if (JSON.stringify(fields) === before) continue;
			copies.draft.updated_at = nextTime(now(), copies.draft.updated_at);
			updated.add(row.id);
		}
	}
	return { from_id: from.id, into_id: into.id, updated_ids: [...updated] };
}

function getEntry({ state }: FixtureContext, input: In<"entries", "get">): Entry {
	const status = input.status ?? "published";
	if ("id" in input) {
		const row = activeRow(state, input.id);
		const found = entryOf(row, input.locale ?? row.source_locale, status);
		if (found === undefined) fail("NOT_FOUND", "글을 찾을 수 없다");
		return found;
	}
	for (const row of state.entries.values()) {
		if (row.trashed_at !== null || row.collection !== input.collection) continue;
		if (copyIn(row, input.locale, status)?.slug === input.slug) return entryOf(row, input.locale, status) as Entry;
	}
	fail("NOT_FOUND", "글을 찾을 수 없다");
}

/** `entries` 리소스의 fixture: core와 같은 입력·출력·실패. */
export function fixtureEntries(context: FixtureContext): Core["entries"] {
	return {
		list: async (input) => listEntries(context, input),
		get: async (input) => getEntry(context, input),
		create: async (input) => createEntry(context, input),
		update: async (input) => updateEntries(context, input),
		publish: async (input) => publishEntry(context, input),
		unpublish: async (input) => unpublishEntry(context, input),
		duplicate: async (input) => duplicateEntry(context, input),
		replaceReferences: async (input) => replaceReferences(context, input),
		addLocale: async (input) => addLocale(context, input),
		removeLocale: async (input) => removeLocale(context, input),
		setSourceLocale: async (input) => setSourceLocale(context, input),
	};
}
