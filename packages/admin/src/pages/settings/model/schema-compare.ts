import type { Collection, Field } from "../../../data/types.ts";
import type { Collections } from "./schema-edit.ts";

// 두 스키마가 같은지 견주는 계산. 속성의 순서와 비어 있거나 꺼진 값(`""` · `false` · 없음)의 차이는 세지 않고, 필드 · 선택지 · 분기 ·
// 컬렉션의 순서는 센다.

type Fields = Readonly<Record<string, Field>>;

/** 고칠 수 있는 값과 고정된 값. 하위 필드는 담지 않고 분기 이름까지만 담는다. */
function attributesOf(field: Field): unknown[] {
	const { type, label, description, required, max, many, to, options } = field as Field & Record<string, unknown>;
	const names = Array.isArray(options) ? options : Object.keys(options ?? {});
	return [type, label || "", description || "", required === true, many === true, max ?? null, to ?? null, names];
}

function shapeOf(fields: Fields): unknown[] {
	return Object.entries(fields).map(([key, field]) => [
		key,
		attributesOf(field),
		field.type === "conditional" ? Object.values(field.options).map((branch) => shapeOf(branch.fields)) : null,
	]);
}

const collectionShape = ({ label, description, icon, body, fields }: Collection): unknown[] => [
	label || "",
	description || "",
	icon || "",
	body === true,
	shapeOf(fields),
];

const isEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** 필드 자신의 값이 같은지. 하위 필드의 차이는 세지 않는다. */
export const sameAttributes = (a: Field, b: Field): boolean => isEqual(attributesOf(a), attributesOf(b));

export const sameFields = (a: Fields, b: Fields): boolean => isEqual(shapeOf(a), shapeOf(b));

export const sameField = (a: Field, b: Field): boolean => sameFields({ field: a }, { field: b });

export const sameCollection = (a: Collection, b: Collection): boolean =>
	isEqual(collectionShape(a), collectionShape(b));

export const sameCollections = (a: Collections, b: Collections): boolean =>
	isEqual(
		Object.entries(a).map(([key, collection]) => [key, collectionShape(collection)]),
		Object.entries(b).map(([key, collection]) => [key, collectionShape(collection)]),
	);
