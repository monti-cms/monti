import type { Collection, Field, Schema } from "../../../data/types.ts";
import { editableDraftKeys, type TextDraftAttributeKey } from "./field-attributes.ts";
import { sameCollections, sameField } from "./schema-compare.ts";
import {
	type CollectionDraft,
	collectionDraftOf,
	collectionFromDraft,
	type FieldDraft,
	fieldDraftOf,
	fieldFromDraft,
	validateFieldOptions,
} from "./schema-draft.ts";
import {
	type Collections,
	type FieldPlace,
	fieldAt,
	fieldsAt,
	own,
	placeId,
	placeOfId,
	removeCollection,
	removeField,
	splitPlace,
	withCollection,
	withField,
} from "./schema-edit.ts";
import { type Edit, type MergeProblems, mergeCollections } from "./schema-merge.ts";
import { mergeLocales } from "./settings-model.ts";

// 설정 화면의 통합 초안: 사이트 이름 · 언어 · 컬렉션의 저장하지 않은 편집. 고치지 않은 것은 담지 않아 서버 값을 그대로 따른다.

/** 스키마 값으로 아직 옮기지 못한 입력칸의 글자(잘못된 최대 글자, 더하지 않은 선택지, 앞뒤 공백). */
type Written = Partial<Record<"label" | "description" | "pending" | TextDraftAttributeKey, string>>;

/** 컬렉션 편집. `base`는 고치기 시작할 때의 스키마이고 저장할 때 `expected`로 보낸다. */
export interface CollectionsEdit extends Edit<Collections> {
	/** 자리(`posts`, `posts.hero.영상.url`)마다 남은 입력칸 글자. */
	written: Readonly<Record<string, Written>>;
	/** 충돌 뒤 최신 스키마에 얹지 못한 항목. 풀릴 때까지 저장할 수 없다. */
	problems: MergeProblems;
}

export interface SettingsDraft {
	siteName?: Edit<string>;
	locales?: Edit<readonly string[]>;
	collections?: CollectionsEdit;
}

/** 추가 칸에 빈칸만 적은 것은 고친 것으로 세지 않는다. */
export const isWritten = (written: Written): boolean =>
	Object.entries(written).some(([name, value]) => name !== "pending" || value.trim() !== "");

export const isDraftDirty = (draft: SettingsDraft): boolean => Object.values(draft).some((edit) => edit !== undefined);

/** 사이트 이름을 고친 초안. 저장된 이름으로 돌아오면 편집을 지운다. */
export function editSiteName(draft: SettingsDraft, saved: string, mine: string): SettingsDraft {
	const base = draft.siteName?.base ?? saved;
	return { ...draft, siteName: mine === base ? undefined : { base, mine } };
}

/** 언어 목록을 고친 초안. 저장된 목록으로 돌아오면 편집을 지운다. */
export function editLocales(draft: SettingsDraft, saved: readonly string[], mine: readonly string[]): SettingsDraft {
	const base = draft.locales?.base ?? saved;
	const isSame = mine.length === base.length && mine.every((code, index) => code === base[index]);
	return { ...draft, locales: isSame ? undefined : { base, mine } };
}

export function collectionsEditOf(draft: SettingsDraft, saved: Collections): CollectionsEdit {
	return draft.collections ?? { base: saved, mine: saved, written: {}, problems: {} };
}

/** 지워진 자리에 딸린 것을 버린다. */
function keepPlaced<T>(record: Readonly<Record<string, T>>, mine: Collections): Record<string, T> {
	const isPlaced = (id: string) => {
		const { collection, path } = placeOfId(id);
		if (path === undefined) return Object.hasOwn(mine, collection);
		// 분기의 자리(`hero.영상`)는 필드가 아니라 필드들이 모인 곳이다.
		return (fieldAt(mine, { collection, path }) ?? fieldsAt(mine, { collection, branch: path })) !== undefined;
	};
	return Object.fromEntries(Object.entries(record).filter(([id]) => isPlaced(id)));
}

/** 컬렉션 편집을 바꾼 초안. 저장된 스키마와 같아지면 편집을 지운다. */
export function withCollectionsEdit(draft: SettingsDraft, edit: CollectionsEdit): SettingsDraft {
	const written = keepPlaced(edit.written, edit.mine);
	const isSame = sameCollections(edit.base, edit.mine) && !Object.values(written).some(isWritten);
	const problems = keepPlaced(edit.problems, edit.mine);
	return { ...draft, collections: isSame ? undefined : { ...edit, written, problems } };
}

/** `draft`의 글자 가운데 스키마 값(`settled`)으로 옮기고 남은 것. */
function leftover<D extends CollectionDraft | FieldDraft>(draft: D, settled: D): Written {
	const names: string[] = "pending" in draft ? [...editableDraftKeys, "pending"] : ["label", "description"];
	const previous = new Map(Object.entries(settled));
	return Object.fromEntries(
		Object.entries(draft).filter(
			([name, value]) => names.includes(name) && typeof value === "string" && value !== previous.get(name),
		),
	);
}

function withWritten(edit: CollectionsEdit, id: string, written: Written): CollectionsEdit {
	const { [id]: _previous, ...rest } = edit.written;
	return { ...edit, written: Object.keys(written).length === 0 ? rest : { ...rest, [id]: written } };
}

/** 필드 패널에 보일 값. 필드가 없으면 `undefined`. */
export function fieldWrittenAt(edit: CollectionsEdit, place: FieldPlace): FieldDraft | undefined {
	const field = fieldAt(edit.mine, place);
	return field && { ...fieldDraftOf(splitPlace(place).key, field), ...own(edit.written, placeId(place)) };
}

/** `기본` 보기에 보일 값. 컬렉션이 없으면 `undefined`. */
export function collectionWrittenAt(edit: CollectionsEdit, key: string): CollectionDraft | undefined {
	const collection = own(edit.mine, key);
	return collection && { ...collectionDraftOf(key, collection), ...own(edit.written, key) };
}

/** 이어받을 값: 손대지 않은 이름 · 설명은 저장된 그대로, 뺐다가 다시 넣은 저장된 분기는 하위 필드까지. */
function inheritedField(base: Field | undefined, mine: Field): Field {
	const { label, description } = base ?? mine;
	if (mine.type !== "conditional") return { ...mine, label, description };
	const saved = base?.type === "conditional" ? base.options : {};
	return { ...mine, label, description, options: { ...saved, ...mine.options } };
}

/** 필드를 적은 대로 고친다. 잘못된 최대 글자는 스키마 값을 그대로 두고 글자로만 남긴다. */
export function writeField(edit: CollectionsEdit, place: FieldPlace, draft: FieldDraft): CollectionsEdit {
	const mine = fieldAt(edit.mine, place);
	if (mine === undefined) return edit;
	const base = fieldAt(edit.base, place);
	const { key } = splitPlace(place);
	const isMaxValid = validateFieldOptions({ type: "text", max: draft.max }, []).ok;
	const max = isMaxValid ? draft.max : fieldDraftOf(key, mine).max;
	const next = fieldFromDraft({ ...draft, max }, inheritedField(base, mine));
	const field = base !== undefined && sameField(base, next) ? base : next;
	const written = leftover(draft, fieldDraftOf(key, field));
	return withWritten({ ...edit, mine: withField(edit.mine, place, field) }, placeId(place), written);
}

/** 컬렉션의 이름 · 설명 · 아이콘 · 본문 사용을 적은 대로 고친다. */
export function writeCollection(edit: CollectionsEdit, key: string, draft: CollectionDraft): CollectionsEdit {
	const mine = own(edit.mine, key);
	if (mine === undefined) return edit;
	const { label, description } = own(edit.base, key) ?? mine;
	const next: Collection = collectionFromDraft(draft, { label, description, fields: mine.fields });
	const written = leftover(draft, collectionDraftOf(key, next));
	return withWritten({ ...edit, mine: withCollection(edit.mine, key, next) }, key, written);
}

/** 필드를 뺀다. 서버에 같은 키가 먼저 생겨 막힌 새 필드면 내 것만 버리고 서버의 것을 남긴다. */
export function dropField(edit: CollectionsEdit, place: FieldPlace): CollectionsEdit {
	const theirs = fieldAt(edit.base, place);
	if (own(edit.problems, placeId(place)) !== "duplicate" || theirs === undefined)
		return { ...edit, mine: removeField(edit.mine, place) };
	const { [placeId(place)]: _solved, ...problems } = edit.problems;
	return { ...edit, mine: withField(edit.mine, place, theirs), problems };
}

/** 컬렉션을 뺀다. 서버에 같은 키가 먼저 생겨 막힌 새 컬렉션이면 내 것만 버리고 서버의 것을 남긴다. */
export function dropCollection(edit: CollectionsEdit, key: string): CollectionsEdit {
	const theirs = own(edit.base, key);
	if (own(edit.problems, key) !== "duplicate" || theirs === undefined)
		return { ...edit, mine: removeCollection(edit.mine, key) };
	const { [key]: _solved, ...problems } = edit.problems;
	return { ...edit, mine: withCollection(edit.mine, key, theirs), problems };
}

export interface RebasedDraft {
	draft: SettingsDraft;
	/** 다른 컬렉션이 가리키게 되어 지우기를 푼 컬렉션들. */
	released: readonly string[];
	/** 원문이 부딪혀 서버의 것을 남겼으면 그 언어. */
	keptSource?: string;
}

/** 충돌 뒤 다시 읽은 스키마로 기준을 옮기고, 그 위에 내 편집을 얹는다. */
export function rebaseDraft(draft: SettingsDraft, latest: Schema): RebasedDraft {
	const locales = draft.locales && mergeLocales(latest.locales, draft.locales);
	const merged = draft.collections && mergeCollections(latest.collections, draft.collections);
	const next = locales ? editLocales({ ...draft, locales: undefined }, latest.locales, locales.locales) : draft;
	return {
		draft: merged
			? withCollectionsEdit(next, {
					base: latest.collections,
					mine: merged.collections,
					written: draft.collections?.written ?? {},
					problems: merged.problems,
				})
			: next,
		released: merged?.released ?? [],
		keptSource: locales?.sourceConflict ? latest.locales[0] : undefined,
	};
}
