import { sqlName, sqlString } from "../../db/sql-text";
import type { CollectionSchema, FieldSchema, ValueFieldSchema } from "../../engine/types";

const marker = "monti:semantic:v1:";

/** 표시 정보와 순서를 빼고, 저장·발행 검증에 관여하는 필드의 의미만 남긴다. */
function valueMeaning(field: ValueFieldSchema): object {
	const common = { type: field.type, required: field.required === true };
	switch (field.type) {
		case "text":
			return { ...common, max: field.max };
		case "select":
			return { ...common, many: field.many === true, options: [...new Set(field.options)].sort() };
		case "media":
			return { ...common, many: field.many === true };
		case "relation":
			return { ...common, many: field.many === true, to: field.to };
		default:
			return common;
	}
}

function fieldMeaning(field: FieldSchema): object {
	if (field.type !== "conditional") return valueMeaning(field);
	return {
		type: field.type,
		required: field.required === true,
		options: Object.fromEntries(
			Object.keys(field.options)
				.sort()
				.map((key) => [key, fieldsMeaning(field.options[key].fields)]),
		),
	};
}

function fieldsMeaning(fields: Record<string, FieldSchema>): object {
	return Object.fromEntries(
		Object.keys(fields)
			.sort()
			.map((key) => [key, fieldMeaning(fields[key])]),
	);
}

/** 컬렉션 저장 의미의 정규화된 JSON. 표시 속성, 키 순서, 같은 의미의 기본값은 버전에 관여하지 않는다. */
export function semanticOf(collection: CollectionSchema): string {
	return JSON.stringify({ body: collection.body === true, fields: fieldsMeaning(collection.fields) });
}

/** 적용 당시의 의미를 읽는다. 알 수 없는 기존 주석은 최초 기준이 없는 DB로 처리한다. */
export function semanticFromComment(comment: string | null): string | undefined {
	if (comment === null || !comment.startsWith(marker)) return undefined;
	const semantic = comment.slice(marker.length);
	try {
		const value: unknown = JSON.parse(semantic);
		return value !== null && typeof value === "object" && !Array.isArray(value) ? semantic : undefined;
	} catch {
		return undefined;
	}
}

/** 기본 컬렉션 marker를 보존하기 위해 데이터 테이블에만 적용된 저장 의미를 기록한다. */
export function recordSemantic(collection: string, semantic: string): string {
	return `comment on table ${sqlName(`${collection}_data`)} is ${sqlString(marker + semantic)}`;
}
