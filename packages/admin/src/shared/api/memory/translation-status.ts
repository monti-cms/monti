import { hashKey } from "@tanstack/react-query";
import type {
	Block,
	Doc,
	CoreEntry as Entry,
	In,
	CoreTranslationStatus as TranslationStatus,
} from "../../../data/types.ts";
import type { TranslationSeen } from "../../../fixtures/builders.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { draftOf } from "./entry-copy.ts";
import { found, type Handlers } from "./store.ts";

// `translationStatus`의 메모리 작업: 번역하는 사람이 확인한 원문을 `translationSeen`에 적어 두고, 읽을 때마다 지금의 원문과 비교한다.

/** 안에 블록을 품는 블록. 스스로는 상태를 갖지 않고 안에 든 블록이 각자 가진다(core `holds: "blocks"`). */
const CONTAINERS: ReadonlySet<string> = new Set(["quote", "bulletList", "orderedList", "listItem", "checklist"]);

/** 본문에서 상태를 갖는 블록들, 읽는 순서로. 구분선은 옮길 글이 없어 상태를 갖지 않는다. */
function unitsOf(blocks: readonly Block[]): Block[] {
	return blocks.flatMap((block) => {
		if (block.type === "divider") return [];
		return CONTAINERS.has(block.type) ? unitsOf(block.children ?? []) : [block];
	});
}

/** 연결할 수 있는 번역 블록의 `id`: 컨테이너와 구분선을 뺀 말단 블록(core와 같다). */
const linkableIn = (body: Doc | undefined) => new Set(unitsOf(body?.blocks ?? []).map((block) => block.id));

/** JSON으로 저장했을 때 같은 값인지. 키의 순서는 보지 않는다. */
const isSame = (a: unknown, b: unknown) => hashKey([a]) === hashKey([b]);

/** 번역 언어 하나: 원문 글과 번역 작업본, 그 확인 기록. */
interface Translation {
	source: Entry;
	draft: Entry;
	seen: TranslationSeen;
}

/** 글의 번역 언어 `locale`. 원문 언어면 `BAD_REQUEST`, 글이나 언어가 없으면 `NOT_FOUND`. */
function translationOf(state: Fixtures, source: Entry, locale: string): Translation {
	if (locale === source.source_locale) {
		throw new AdminClientError("BAD_REQUEST", "원문 언어에는 번역 상태가 없다");
	}
	const seen = state.translationSeen[source.id]?.[locale] ?? { fields: {}, blocks: {} };
	return { source, draft: draftOf(state, source, locale), seen };
}

const fieldKeys = (state: Fixtures, entry: Entry) =>
	Object.keys(state.schema.collections[entry.collection]?.fields ?? {});

function fieldStatus(seen: TranslationSeen["fields"], key: string, value: unknown) {
	if (!Object.hasOwn(seen, key)) return { status: "unseen" as const };
	const seen_value = seen[key];
	return { status: isSame(seen_value, value ?? null) ? ("seen" as const) : ("outdated" as const), seen_value };
}

/** 연결한 번역 블록이 번역 본문에서 지워진 블록은 기록이 없는 것처럼 미확인 상태다. */
function blockStatus(seen: TranslationSeen["blocks"], block: Block, linkable: ReadonlySet<string>) {
	const record = Object.hasOwn(seen, block.id) ? seen[block.id] : undefined;
	if (record === undefined) return { id: block.id, status: "unseen" as const };
	if (record.link !== undefined && !linkable.has(record.link)) return { id: block.id, status: "unseen" as const };
	const same = isSame(record.seen_value, block);
	return { id: block.id, status: same ? ("seen" as const) : ("outdated" as const), ...record };
}

/** 기록에 남은 원문 블록 가운데 원문 본문에서 지워졌고, 연결한 번역 블록을 지금의 원문 블록이 가져가지 않은 것. */
function removedBlocks(seen: TranslationSeen["blocks"], units: readonly Block[], linkable: ReadonlySet<string>) {
	const unitIds = new Set(units.map((block) => block.id));
	const claimed = new Set(units.filter((block) => Object.hasOwn(seen, block.id)).map((block) => seen[block.id]?.link));
	return Object.entries(seen).flatMap(([id, { link, seen_value }]) => {
		if (unitIds.has(id) || link === undefined || !linkable.has(link) || claimed.has(link)) return [];
		return [{ id, link, seen_value }];
	});
}

function statusOf(state: Fixtures, { source, draft, seen }: Translation): TranslationStatus {
	const { id, collection, source_locale } = source;
	const linkable = linkableIn(draft.body);
	const units = unitsOf(source.body?.blocks ?? []);
	return {
		id,
		collection,
		locale: draft.locale,
		source_locale,
		fields: Object.fromEntries(
			fieldKeys(state, source).map((key) => [key, fieldStatus(seen.fields, key, source.fields[key])]),
		),
		blocks: units.map((block) => blockStatus(seen.blocks, block, linkable)),
		removed_blocks: removedBlocks(seen.blocks, units, linkable),
	};
}

/** 원문에서 지워진 블록은 원문 변경으로 센다. */
function countOf({ fields, blocks, removed_blocks, ...rest }: TranslationStatus) {
	const statuses = [...Object.values(fields), ...blocks].map((unit) => unit.status);
	const count = (wanted: "outdated" | "unseen") => statuses.filter((status) => status === wanted).length;
	return { ...rest, outdated_count: count("outdated") + removed_blocks.length, unseen_count: count("unseen") };
}

type UpdateInput = In<"translationStatus", "update">;

/** 확인한 필드마다 지금의 원문 값을 적거나 지운 기록. 컬렉션에 없는 필드는 거절한다. */
function confirmedFields(state: Fixtures, { source, seen }: Translation, changes: UpdateInput["fields"] = {}) {
	const keys = new Set(fieldKeys(state, source));
	const next = { ...seen.fields };
	for (const [key, change] of Object.entries(changes)) {
		if (!keys.has(key)) throw new AdminClientError("BAD_REQUEST", `원문에 "${key}" 필드가 없다`);
		if (change === null) delete next[key];
		else next[key] = structuredClone(source.fields[key] ?? null);
	}
	return next;
}

const notUnit = (id: string) => new AdminClientError("BAD_REQUEST", `"${id}"는 상태를 갖는 원문 블록이 아니다`);

/**
 * 연결하거나 번역 제외한 원문 블록마다 지금 모습을 적거나 지운 기록. 상태가 없는 원문 블록이나 없는 번역 블록은 거절한다.
 * 기록을 지울 때(`null`)는 원문 본문에서 지워졌지만 요청 전에 기록이 있던 블록도 받는다. 번역 블록과 이으면, 원문에서 지워진 블록이
 * 그 번역 블록과 이었던 기록은 지운다.
 */
function confirmedBlocks({ source, draft, seen }: Translation, changes: UpdateInput["blocks"] = {}) {
	const units = new Map(unitsOf(source.body?.blocks ?? []).map((block) => [block.id, block]));
	const linkable = linkableIn(draft.body);
	const next = { ...seen.blocks };
	// 같은 요청의 연결이 먼저 지운 기록도 지울 수 있게, 요청 전의 기록으로 판단한다.
	const initialSeenIds = new Set(Object.keys(seen.blocks));
	for (const [id, change] of Object.entries(changes)) {
		const block = units.get(id);
		if (change === null) {
			if (block === undefined && !initialSeenIds.has(id)) throw notUnit(id);
			delete next[id];
			continue;
		}
		if (block === undefined) throw notUnit(id);
		if ("link" in change) {
			if (!linkable.has(change.link)) {
				throw new AdminClientError("BAD_REQUEST", `번역 본문에 "${change.link}" 블록이 없다`);
			}
			for (const [oldId, record] of Object.entries(next)) {
				if (!units.has(oldId) && record.link === change.link) delete next[oldId];
			}
		}
		next[id] = { ...change, seen_value: structuredClone(block) };
	}
	return next;
}

export const translationStatus: Handlers<"translationStatus"> = {
	get: (state, { id, locale }) => ({
		out: statusOf(state, translationOf(state, found(state.entries, id, "글"), locale)),
	}),
	list: (state, input = {}) => {
		const { id, collection, locale } = input;
		if (collection !== undefined && !Object.hasOwn(state.schema.collections, collection)) {
			throw new AdminClientError("BAD_REQUEST", `스키마에 없는 컬렉션이다: ${collection}`);
		}
		const out = state.entries
			.filter((entry) => (id === undefined || entry.id === id) && (collection ?? entry.collection) === entry.collection)
			.flatMap((entry) =>
				Object.keys(entry.locales)
					.filter((code) => code !== entry.source_locale && (locale ?? code) === code)
					.map((code) => countOf(statusOf(state, translationOf(state, entry, code)))),
			);
		return { out };
	},
	update: (state, { id, locale, fields, blocks }) => {
		const row = translationOf(state, found(state.entries, id, "글"), locale);
		const seen = { fields: confirmedFields(state, row, fields), blocks: confirmedBlocks(row, blocks) };
		const translationSeen = { ...state.translationSeen, [id]: { ...state.translationSeen[id], [locale]: seen } };
		return { out: statusOf(state, { ...row, seen }), next: { ...state, translationSeen } };
	},
};
