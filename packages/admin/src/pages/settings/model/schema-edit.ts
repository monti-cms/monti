import type { Collection, Field, Schema } from "../../../data/types.ts";

// 컬렉션 맵을 원본 그대로 두고 고치는 계산. 필드의 자리는 `title`(최상위)이나 `hero.영상.url`(조건부 하위 필드)로 적는다.

export type Collections = Schema["collections"];
export type FieldType = Field["type"];
export type ConditionalField = Extract<Field, { type: "conditional" }>;
type Fields = Record<string, Field>;

/** 필드들이 모인 자리: 컬렉션의 최상위(`branch` 없음)나 조건부 필드의 분기 하나. */
export interface FieldGroup {
	collection: string;
	/** 조건부 필드와 분기를 이은 `hero.영상`. */
	branch?: string;
}

/** 필드 하나의 자리. */
export interface FieldPlace {
	collection: string;
	path: string;
}

/** 자리를 모인 곳과 키로 나눈다. `hero.영상.url`이면 `hero.영상`과 `url`이다. */
export function splitPlace({ collection, path }: FieldPlace): { group: FieldGroup; key: string } {
	const at = path.lastIndexOf(".");
	if (at < 0) return { group: { collection }, key: path };
	return { group: { collection, branch: path.slice(0, at) }, key: path.slice(at + 1) };
}

/** 자리를 이름 하나로 적는다. 키에는 점을 쓸 수 없어 되돌려 읽을 수 있다. 컬렉션의 자리는 그 키다. */
export function placeId({ collection, path }: FieldPlace): string {
	return `${collection}.${path}`;
}

/** 자리의 이름을 되돌려 읽는다. `path`가 없으면 컬렉션이다. */
export function placeOfId(id: string): { collection: string; path?: string } {
	const at = id.indexOf(".");
	return at < 0 ? { collection: id } : { collection: id.slice(0, at), path: id.slice(at + 1) };
}

/** 모인 곳 안의 키를 주소에 쓰는 자리 이름으로 잇는다. */
export function pathIn(branch: string | undefined, key: string): string {
	return branch === undefined ? key : `${branch}.${key}`;
}

/** 모든 필드(조건부 하위 필드 포함)의 자리. */
export function fieldPlaces(collection: string, fields: Readonly<Fields>, branch?: string): FieldPlace[] {
	return Object.entries(fields).flatMap(([key, field]) => {
		const path = pathIn(branch, key);
		const inner = field.type === "conditional" ? Object.entries(field.options) : [];
		return [
			{ collection, path },
			...inner.flatMap(([name, { fields: subfields }]) => fieldPlaces(collection, subfields, pathIn(path, name))),
		];
	});
}

/** 제 것인 값. 물려받은 이름(`constructor`)은 없는 것으로 본다. */
export function own<T>(record: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
	return record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;
}

/** 모인 곳의 필드들. 컬렉션이나 조건부 필드, 분기가 없으면 `undefined`. */
export function fieldsAt(collections: Collections, { collection, branch }: FieldGroup): Fields | undefined {
	const fields = own(collections, collection)?.fields;
	if (branch === undefined) return fields;
	const [parentKey = "", branchName = "", ...rest] = branch.split(".");
	const parent = own(fields, parentKey);
	if (rest.length > 0 || parent?.type !== "conditional") return undefined;
	return own(parent.options, branchName)?.fields;
}

/** 자리의 필드. 없으면 `undefined`. */
export function fieldAt(collections: Collections, place: FieldPlace): Field | undefined {
	const { group, key } = splitPlace(place);
	return own(fieldsAt(collections, group), key);
}

/** 키 하나의 순서를 `delta`만큼 옮긴 새 이름 목록. 끝을 넘으면 그대로 둔다. */
export function moveName(names: readonly string[], name: string, delta: number): string[] {
	const from = names.indexOf(name);
	const to = from + delta;
	if (from < 0 || to < 0 || to >= names.length) return [...names];
	const rest = names.filter((item) => item !== name);
	return [...rest.slice(0, to), name, ...rest.slice(to)];
}

/** 이름 하나를 뺀 새 목록. 하나 남은 이름은 빼지 않는다. */
export function removeName(names: readonly string[], name: string): string[] {
	return names.length > 1 ? names.filter((item) => item !== name) : [...names];
}

function pickInOrder<T>(record: Readonly<Record<string, T>>, names: readonly string[]): Record<string, T> {
	return Object.fromEntries(names.map((name) => [name, record[name] as T]));
}

/** 컬렉션 하나를 바꾼 새 맵. 순서는 그대로다. */
export function withCollection(collections: Collections, key: string, next: Collection): Collections {
	return { ...collections, [key]: next };
}

/** 모인 곳의 필드들을 바꾼 새 컬렉션 맵. 모인 곳이 없으면 원본을 돌려준다. */
function withFields(collections: Collections, group: FieldGroup, next: Fields): Collections {
	const collection = own(collections, group.collection);
	if (collection === undefined || fieldsAt(collections, group) === undefined) return collections;
	if (group.branch === undefined) return withCollection(collections, group.collection, { ...collection, fields: next });
	const [parentKey = "", branchName = ""] = group.branch.split(".");
	const parent = collection.fields[parentKey] as ConditionalField;
	// 조건부 필드 안에는 조건부 필드를 둘 수 없어, 하위 필드 자리에는 값 필드만 온다.
	const branch = { fields: next as ConditionalField["options"][string]["fields"] };
	const options = { ...parent.options, [branchName]: branch };
	return withFields(
		collections,
		{ collection: group.collection },
		{
			...collection.fields,
			[parentKey]: { ...parent, options },
		},
	);
}

/** 필드 하나를 넣거나 바꾼 새 컬렉션 맵. 없던 키는 맨 뒤에 선다. */
export function withField(collections: Collections, place: FieldPlace, field: Field): Collections {
	const { group, key } = splitPlace(place);
	return withFields(collections, group, { ...fieldsAt(collections, group), [key]: field });
}

function moveInGroup(collections: Collections, place: FieldPlace, delta: number): Collections {
	const { group, key } = splitPlace(place);
	const fields = fieldsAt(collections, group) ?? {};
	const names = Object.keys(fields);
	const moved = moveName(names, key, delta);
	if (moved.every((name, index) => name === names[index])) return collections;
	return withFields(collections, group, pickInOrder(fields, moved));
}

/** 최상위 필드의 순서를 `delta`칸 옮긴 새 컬렉션 맵. 끝에 닿아 차례가 그대로면 원본을 돌려준다. */
export function moveField(
	collections: Collections,
	at: { collection: string; field: string },
	delta: number,
): Collections {
	return moveInGroup(collections, { collection: at.collection, path: at.field }, delta);
}

/** 조건부 필드의 하위 필드 순서를 그 분기 안에서 `delta`칸 옮긴 새 컬렉션 맵. */
export function moveSubfield(
	collections: Collections,
	at: { collection: string; field: string; branch: string; subfield: string },
	delta: number,
): Collections {
	return moveInGroup(
		collections,
		{ collection: at.collection, path: `${at.field}.${at.branch}.${at.subfield}` },
		delta,
	);
}

interface BranchPlace {
	collection: string;
	field: string;
	branch: string;
}

function rearrangeBranches(
	collections: Collections,
	{ collection, field }: BranchPlace,
	arrange: (names: readonly string[]) => string[],
): Collections {
	const place = { collection, path: field };
	const parent = fieldAt(collections, place);
	if (parent?.type !== "conditional") return collections;
	const options = pickInOrder(parent.options, arrange(Object.keys(parent.options)));
	return withField(collections, place, { ...parent, options });
}

/** 조건부 필드의 분기 순서를 `delta`칸 옮긴 새 컬렉션 맵. 하위 필드는 분기를 따라간다. */
export function moveBranch(collections: Collections, at: BranchPlace, delta: number): Collections {
	return rearrangeBranches(collections, at, (names) => moveName(names, at.branch, delta));
}

/** 분기 하나를 하위 필드와 함께 뺀 새 컬렉션 맵. 하나 남은 분기는 빼지 않는다. */
export function removeBranch(collections: Collections, at: BranchPlace): Collections {
	return rearrangeBranches(collections, at, (names) => removeName(names, at.branch));
}

/** 필드 하나를 뺀 새 컬렉션 맵. */
export function removeField(collections: Collections, place: FieldPlace): Collections {
	const { group, key } = splitPlace(place);
	const { [key]: _removed, ...rest } = fieldsAt(collections, group) ?? {};
	return withFields(collections, group, rest);
}

/** 컬렉션 하나를 뺀 새 맵. */
export function removeCollection(collections: Collections, key: string): Collections {
	const { [key]: _removed, ...rest } = collections;
	return rest;
}

/** 컬렉션의 모든 관계 필드(조건부 하위 필드 포함)의 자리와 필드. */
function relationsOf(collection: string, fields: Fields): (FieldPlace & { field: Field; to: string })[] {
	return Object.entries(fields).flatMap(([key, field]) => {
		if (field.type === "relation") return [{ collection, path: key, field, to: field.to }];
		if (field.type !== "conditional") return [];
		return Object.entries(field.options).flatMap(([branch, { fields: subfields }]) =>
			relationsOf(collection, subfields).map((found) => ({ ...found, path: `${key}.${branch}.${found.path}` })),
		);
	});
}

/** 컬렉션을 가리키는 관계 필드들(조건부 하위 필드 포함)의 자리와 이름. */
export interface CollectionUse extends FieldPlace {
	collectionLabel: string;
	fieldLabel: string;
}

/** `key`를 가리키는 관계 필드를 모두 찾는다. 자기 자신을 가리키는 것도 담는다. */
export function usesOfCollection(collections: Collections, key: string): CollectionUse[] {
	return Object.entries(collections).flatMap(([collection, { label, fields }]) =>
		relationsOf(collection, fields)
			.filter(({ to }) => to === key)
			.map(({ path, field }) => ({
				collection,
				path,
				collectionLabel: label || collection,
				fieldLabel: field.label || splitPlace({ collection, path }).key,
			})),
	);
}
