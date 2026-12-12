import type { Doc, Entry } from "../../../data/types.ts";
import { filterEntries } from "../../../fixtures/query.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { found, type Handlers, paged, replaced } from "./store.ts";

// `entries`의 메모리 작업. 픽스처의 글은 원문 언어의 작업본 한 벌이고, 언어별 상태는 `locales`에 있다.
// core의 입력 검증 · 잠금 · 충돌 검사는 흉내 내지 않는다: 일부러 낼 오류는 `failOn`으로 고른다.
// 받지만 쓰지 않는 입력: `list`의 `draft` · `fallback` · `sort` · `order` · `where` · `relation` · `search_in`(픽스처 차례
// 그대로), `get` · `update`의 `locale`과 `get`의 `draft`(언어마다 따로 된 작업본 · 발행본이 없다).

/** 글 하나를 바꾼 픽스처와 바뀐 글. */
function touched(state: Fixtures, id: string, change: (entry: Entry) => Entry) {
	const entry = change(found(state.entries, id, "글"));
	return { out: entry, next: { ...state, entries: replaced(state.entries, id, () => entry) } };
}

/** 같은 컬렉션 · 언어에서 아직 쓰지 않은 `base`, `<base>-2`, `<base>-3`… 가운데 첫 번째. */
function freeSlug(state: Fixtures, source: Entry, base: string): string {
	const taken = new Set(
		state.entries.filter((entry) => entry.collection === source.collection).map((entry) => entry.slug),
	);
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

export const entries: Handlers<"entries"> = {
	list: (state, input) => {
		const filtered = filterEntries(state.entries, {
			collection: input?.collection,
			locale: input?.locale,
			folder: input?.folder_id,
			q: input?.search,
		}).filter(
			(entry) =>
				input?.publication === undefined ||
				input.publication.includes(entry.locales[input.locale ?? entry.source_locale] ?? "draft"),
		);
		return { out: paged(filtered, input) };
	},
	get: (state, input) => {
		if ("id" in input) return { out: found(state.entries, input.id, "글") };
		const entry = state.entries.find(
			(item) => item.collection === input.collection && item.slug === input.slug && input.locale in item.locales,
		);
		if (entry === undefined) throw new AdminClientError("NOT_FOUND", `글이 없다: ${input.slug}`);
		return { out: entry };
	},
	create: (state, input) => {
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
	},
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
		return touched(state, input.id, (entry) => ({
			...entry,
			slug: input.slug === undefined ? entry.slug : input.slug,
			folder_id: input.folder_id === undefined ? entry.folder_id : input.folder_id,
			fields: input.fields ?? entry.fields,
			body: input.body === undefined ? entry.body : (input.body as Doc),
			updated_at: new Date(),
		}));
	},
	publish: (state, input) =>
		touched(state, input.id, (entry) => ({
			...entry,
			published_at: input.published_at === undefined ? new Date() : new Date(input.published_at),
			locales: { ...entry.locales, [input.locale ?? entry.source_locale]: "published" },
		})),
	unpublish: (state, input) =>
		touched(state, input.id, (entry) => ({
			...entry,
			published_at: null,
			locales: { ...entry.locales, [input.locale ?? entry.source_locale]: "draft" },
		})),
	duplicate: (state, input) => {
		const source = found(state.entries, input.id, "글");
		const now = new Date();
		const copy: Entry = {
			...source,
			id: crypto.randomUUID(),
			slug: input.slug ?? (source.slug === null ? null : freeSlug(state, source, source.slug)),
			published_at: null,
			created_at: now,
			updated_at: now,
			locales: Object.fromEntries(Object.keys(source.locales).map((code) => [code, "draft" as const])),
		};
		return { out: copy, next: { ...state, entries: [copy, ...state.entries] } };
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
		touched(state, input.id, (entry) => ({ ...entry, locales: { ...entry.locales, [input.locale]: "draft" } })),
	removeLocale: (state, input) => {
		const { next } = touched(state, input.id, (entry) => {
			const { [input.locale]: _removed, ...locales } = entry.locales;
			return { ...entry, locales };
		});
		return { out: { id: input.id, locale: input.locale }, next };
	},
	setSourceLocale: (state, input) =>
		touched(state, input.id, (entry) => ({ ...entry, source_locale: input.locale, locale: input.locale })),
};
