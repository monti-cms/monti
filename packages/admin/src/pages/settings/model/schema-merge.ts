import type { Collection, Field } from "../../../data/types.ts";
import { type Collections, type ConditionalField, type FieldPlace, fieldAt, withField } from "./schema-edit.ts";

// 읽어 둔 뒤 서버가 바뀌었을 때, 내가 바꾼 것만 최신 스키마 위에 얹는 계산. 바뀐 것이 없으면 내 값 그대로가 된다.

/** 편집을 시작할 때의 값과 내가 고친 값. */
export interface Edit<T> {
	base: T;
	mine: T;
}

/** 이 탭이 폼 밖에서 저장한 것(줄 옮기기): 저장한 기준과 저장된 결과. */
export interface OwnWrite {
	from: Collections;
	to: Collections;
}

/**
 * 폼 밖의 저장이 초안과 같은 기준에서 나갔으면 그 결과로 초안의 기준을 옮긴다. 서버가 그 기준이 최신임을 확인하고 받은 저장이라 그사이
 * 다른 사람의 수정은 없다. 기준이 순서까지 같지 않으면 그대로 두어 충돌로 드러난다.
 */
export function afterOwnWrite(expected: Collections, { from, to }: OwnWrite): Collections {
	return JSON.stringify(expected) === JSON.stringify(from) ? to : expected;
}

type MergeRejection = "missing" | "structure";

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

function mergeBranches(latest: ConditionalField, base: ConditionalField, mine: ConditionalField): ConditionalField {
	const names = mergeNames(Object.keys(latest.options), {
		base: Object.keys(base.options),
		mine: Object.keys(mine.options),
	});
	const options = names.map((name) => [
		name,
		Object.hasOwn(latest.options, name) ? latest.options[name] : { fields: {} },
	]);
	return { ...latest, options: Object.fromEntries(options) };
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
): { ok: true; field: Field; collections: Collections } | { ok: false; reason: MergeRejection } {
	const current = fieldAt(latest, place);
	if (current === undefined) return { ok: false, reason: "missing" };
	if (!hasSameStructure(base, current)) return { ok: false, reason: "structure" };
	let field = mergeAttributes(current, { base, mine }, ["label", "description", "required", "max"]);
	if (field.type === "select" && base.type === "select" && mine.type === "select") {
		field = { ...field, options: mergeNames(field.options, { base: base.options, mine: mine.options }) };
	} else if (field.type === "conditional" && base.type === "conditional" && mine.type === "conditional") {
		field = mergeBranches(field, base, mine);
	}
	return { ok: true, field, collections: withField(latest, place, field) };
}

/** 최신 컬렉션에 내가 바꾼 이름 · 설명 · 본문 사용만 얹는다. */
export function mergeCollectionEdit(latest: Collection, edit: Edit<Collection>): Collection {
	return mergeAttributes(latest, edit, ["label", "description", "body"]);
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
