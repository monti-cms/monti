import type { Collection, Field } from "../../../data/types.ts";
import { sameCollection, sameField, sameFields } from "./schema-compare.ts";
import {
	type Collections,
	type ConditionalField,
	type FieldGroup,
	type FieldPlace,
	fieldAt,
	fieldsAt,
	own,
	pathIn,
	placeId,
	usesOfCollection,
} from "./schema-edit.ts";

// 읽어 둔 뒤 서버가 바뀌었을 때, 내가 바꾼 것만 최신 스키마 위에 얹는 계산. 바뀐 것이 없으면 내 값 그대로가 된다.

/** 편집을 시작할 때의 값과 내가 고친 값. */
export interface Edit<T> {
	base: T;
	mine: T;
}

/** 내 수정을 최신 스키마 위에 얹지 못한 까닭: 그사이 지워졌거나, 고정된 구조가 바뀌었거나, 같은 키가 먼저 생겼다. */
export type MergeProblem = "missing" | "structure" | "duplicate";

/** 얹지 못해 내 것 그대로 둔 항목의 자리(`posts`, `posts.hero.영상.url`)와 까닭. */
export type MergeProblems = Readonly<Record<string, MergeProblem>>;

interface Merged<T> {
	value: T;
	problems: MergeProblems;
}

type Fields = Readonly<Record<string, Field>>;

/** 비어 있거나 꺼진 값은 적지 않은 것과 같다. */
const sameValue = (a: unknown, b: unknown): boolean => (a || undefined) === (b || undefined);

/** `names`의 값 가운데 내가 바꾼 것만 최신 값에 얹는다. 비우거나 끈 값은 지운다. */
function mergeAttributes<T extends object>(latest: T, { base, mine }: Edit<object>, names: readonly string[]): T {
	const read = (value: object, name: string): unknown => (value as Record<string, unknown>)[name];
	const changed = names.filter((name) => !sameValue(read(base, name), read(mine, name)));
	const kept = Object.entries(latest).filter(([name]) => !changed.includes(name));
	const set = changed.filter((name) => read(mine, name)).map((name) => [name, read(mine, name)]);
	return Object.fromEntries([...kept, ...set]) as T;
}

/** 내가 순서를 바꿨으면 함께 아는 이름들을 제자리들 안에서 내 차례로 세운다. */
function reorderShared(names: readonly string[], { base, mine }: Edit<readonly string[]>): string[] {
	const isShared = (name: string) => names.includes(name) && base.includes(name) && mine.includes(name);
	const myOrder = mine.filter(isShared);
	if (base.filter(isShared).every((name, index) => name === myOrder[index])) return [...names];
	return names.map((name) => (isShared(name) ? (myOrder.shift() as string) : name));
}

/**
 * 이름 목록(선택지 · 분기)의 증감과 순서를 최신 목록에 얹는다. 내가 뺀 것은 빠지고, 서버가 뺀 것은 되살리지 않으며,
 * 내가 더한 것은 내 목록에서 뒤에 있던 이름 앞(없으면 맨 끝)에 선다.
 */
function mergeNames(latest: readonly string[], edit: Edit<readonly string[]>): string[] {
	const { base, mine } = edit;
	const kept = latest.filter((name) => mine.includes(name) || !base.includes(name));
	const merged = reorderShared(kept, edit);
	const added = mine.filter((name) => !base.includes(name) && !merged.includes(name));
	for (const name of added.reverse()) {
		const next = mine.slice(mine.indexOf(name) + 1).find((later) => merged.includes(later));
		merged.splice(next === undefined ? merged.length : merged.indexOf(next), 0, name);
	}
	return merged;
}

interface ItemRules<T> {
	same: (a: T, b: T) => boolean;
	/** 이름이 가리키는 자리. */
	placeOf: (name: string) => string;
	/** 양쪽이 다 지닌 것에 내가 고친 것을 얹는다. */
	merge: (name: string, latest: T, edit: Edit<T>) => Merged<T>;
	/** 양쪽이 저마다 만든 같은 이름을 여기에서 시작한 것으로 보고 합친다. 없으면 `duplicate`로 거절한다. */
	blank?: T;
}

/** 이름 하나를 합친다. 내가 손대지 않은 것은 최신 값이 되고, 합칠 수 없으면 내 것을 까닭과 함께 남긴다. */
function mergeItem<T>(name: string, latest: T | undefined, edit: Partial<Edit<T>>, rules: ItemRules<T>): Merged<T> {
	const { mine, base = latest === undefined ? undefined : rules.blank } = edit;
	const kept = (value: T, problem?: MergeProblem): Merged<T> => ({
		value,
		problems: problem === undefined ? {} : { [rules.placeOf(name)]: problem },
	});
	if (mine === undefined) return kept(latest as T);
	if (latest === undefined) return kept(mine, base === undefined ? undefined : "missing");
	if (rules.same(base ?? latest, mine)) return kept(latest);
	return base === undefined ? kept(mine, "duplicate") : rules.merge(name, latest, { base, mine });
}

/** 이름 붙은 것들(컬렉션 · 필드 · 분기)을 합친다. 서버가 지운 것은 내가 그 안을 고쳤을 때만 남는다. */
function mergeItems<T>(
	latest: Readonly<Record<string, T>>,
	{ base, mine }: Edit<Readonly<Record<string, T>>>,
	rules: ItemRules<T>,
): Merged<Record<string, T>> {
	const isLostEdit = (name: string) => {
		const [before, written] = [own(base, name), own(mine, name)];
		return before && written && own(latest, name) === undefined && !rules.same(before, written);
	};
	const names = mergeNames(Object.keys(latest), {
		base: Object.keys(base).filter((name) => !isLostEdit(name)),
		mine: Object.keys(mine),
	});
	const items = names.map((name) => {
		const edit = { base: own(base, name), mine: own(mine, name) };
		return [name, mergeItem(name, own(latest, name), edit, rules)] as const;
	});
	return {
		value: Object.fromEntries(items.map(([name, { value }]) => [name, value])),
		problems: Object.assign({}, ...items.map(([, { problems }]) => problems)),
	};
}

/** 모인 곳(컬렉션의 최상위나 분기 하나)의 필드들을 합친다. */
function mergeFields(latest: Collections, group: FieldGroup, edit: Edit<Fields>): Merged<Record<string, Field>> {
	const placeOf = (key: string): FieldPlace => ({
		collection: group.collection,
		path: pathIn(group.branch, key),
	});
	return mergeItems<Field>(fieldsAt(latest, group) ?? {}, edit, {
		same: sameField,
		placeOf: (key) => placeId(placeOf(key)),
		merge: (key, _current, edit) => {
			const merged = mergeFieldEdit(latest, placeOf(key), edit);
			if (merged.ok) return { value: merged.field, problems: merged.problems };
			return { value: edit.mine, problems: { [placeId(placeOf(key))]: merged.reason } };
		},
	});
}

/** 분기의 증감 · 순서와, 분기마다의 하위 필드를 합친다. */
function mergeBranches(
	latest: Collections,
	{ collection, path }: FieldPlace,
	{ base, mine }: Edit<ConditionalField["options"]>,
): Merged<ConditionalField["options"]> {
	const current = fieldAt(latest, { collection, path }) as ConditionalField;
	return mergeItems<ConditionalField["options"][string]>(
		current.options,
		{ base, mine },
		{
			same: (a, b) => sameFields(a.fields, b.fields),
			placeOf: (name) => placeId({ collection, path: pathIn(path, name) }),
			merge: (name, _current, branch) => {
				const edit = { base: branch.base.fields, mine: branch.mine.fields };
				const { value, problems } = mergeFields(latest, { collection, branch: pathIn(path, name) }, edit);
				return { value: { fields: value as ConditionalField["options"][string]["fields"] }, problems };
			},
			blank: { fields: {} },
		},
	);
}

/** 만든 뒤에는 못 바꾸는 것(종류 · 관계 대상 · 여러 개)이 그대로인지. */
function hasSameStructure(a: Field, b: Field): boolean {
	const targetOf = (field: Field) => (field.type === "relation" ? field.to : undefined);
	const isMany = (field: Field) => "many" in field && field.many === true;
	return a.type === b.type && targetOf(a) === targetOf(b) && isMany(a) === isMany(b);
}

/** 최신 스키마의 필드에 내가 바꾼 값만 얹는다. 필드나 그 위 분기가 사라졌거나 고정된 구조가 바뀌었으면 거절한다. */
export function mergeFieldEdit(
	latest: Collections,
	place: FieldPlace,
	{ base, mine }: Edit<Field>,
): { ok: true; field: Field; problems: MergeProblems } | { ok: false; reason: MergeProblem } {
	const current = fieldAt(latest, place);
	if (current === undefined) return { ok: false, reason: "missing" };
	if (!hasSameStructure(base, current)) return { ok: false, reason: "structure" };
	const field = mergeAttributes(current, { base, mine }, ["label", "description", "required", "max"]);
	if (field.type === "select" && base.type === "select" && mine.type === "select") {
		const options = mergeNames(field.options, { base: base.options, mine: mine.options });
		return { ok: true, field: { ...field, options }, problems: {} };
	}
	if (field.type === "conditional" && base.type === "conditional" && mine.type === "conditional") {
		const { value, problems } = mergeBranches(latest, place, { base: base.options, mine: mine.options });
		return { ok: true, field: { ...field, options: value }, problems };
	}
	return { ok: true, field, problems: {} };
}

/** 컬렉션들을 합친다. 내가 바꾼 이름 · 설명 · 본문 사용과 필드만 최신 컬렉션에 얹는다. */
function mergeAll(latest: Collections, edit: Edit<Collections>): Merged<Record<string, Collection>> {
	return mergeItems<Collection>(latest, edit, {
		same: sameCollection,
		placeOf: (key) => key,
		merge: (key, current, { base, mine }) => {
			const { value, problems } = mergeFields(latest, { collection: key }, { base: base.fields, mine: mine.fields });
			const merged = mergeAttributes(current, { base, mine }, ["label", "description", "icon", "body"]);
			return { value: { ...merged, fields: value }, problems };
		},
	});
}

export interface MergedCollections {
	collections: Collections;
	problems: MergeProblems;
	/** 그사이 다른 컬렉션이 가리키게 되어 지우기를 푼 컬렉션들. */
	released: readonly string[];
}

/** 최신 스키마 위에 내 편집을 얹는다. 지우려던 컬렉션을 다른 컬렉션이 가리키고 있으면 그 지우기만 푼다. */
export function mergeCollections(latest: Collections, { base, mine }: Edit<Collections>): MergedCollections {
	let released: string[] = [];
	for (;;) {
		const known = Object.fromEntries(Object.entries(base).filter(([key]) => !released.includes(key)));
		const { value, problems } = mergeAll(latest, { base: known, mine });
		const blocked = Object.keys(latest).filter(
			(key) => !Object.hasOwn(value, key) && usesOfCollection(value, key).some((use) => use.collection !== key),
		);
		if (blocked.length === 0) return { collections: value, problems, released };
		// 되살린 컬렉션이 또 다른 지운 컬렉션을 가리킬 수 있어 막힌 것이 없을 때까지 다시 본다.
		released = [...released, ...blocked];
	}
}

/** 저장하면 하위 필드와 함께 지워질 분기 하나. */
export interface DeletedBranch {
	name: string;
	fields: readonly string[];
}

/** `names` 가운데 지금 필드에 있는 분기와 그 하위 필드들. */
export function deletedBranches(field: Field, names: readonly string[]): DeletedBranch[] {
	if (field.type !== "conditional") return [];
	return Object.entries(field.options)
		.filter(([name]) => names.includes(name))
		.map(([name, branch]) => ({ name, fields: Object.keys(branch.fields) }));
}

/** 사용자가 확인한 것보다 더 지워지는지. 확인한 적이 없으면 지울 분기가 있기만 해도 참이다. */
export function isDeletionWidened(confirmed: readonly DeletedBranch[], now: readonly DeletedBranch[]): boolean {
	return now.some(({ name, fields }) => {
		const known = confirmed.find((branch) => branch.name === name);
		return known === undefined || fields.some((field) => !known.fields.includes(field));
	});
}
