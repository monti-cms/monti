import type { CollectionSchema, FieldSchema, ValueFieldSchema } from "../../engine/types";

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

interface MeaningField {
	type: string;
	many?: boolean;
	to?: string;
	options?: Record<string, Record<string, MeaningField>> | string[];
}
interface Meaning {
	body: boolean;
	fields: Record<string, MeaningField>;
}

/** 이전 필드의 저장 경로와 표현을 모두 보존하는지 판정한다. 검증 규칙은 저장 표현과 분리한다. */
function retainedFields(previous: Record<string, MeaningField>, next: Record<string, MeaningField>): boolean {
	return Object.entries(previous).every(([key, field]) => {
		const current = Object.hasOwn(next, key) ? next[key] : undefined;
		if (current === undefined || field.type !== current.type || field.many !== current.many || field.to !== current.to)
			return false;
		if (field.type !== "conditional") return true;
		const branches = field.options as Record<string, Record<string, MeaningField>>;
		const additions = current.options as Record<string, Record<string, MeaningField>>;
		return Object.entries(branches).every(
			([branch, fields]) => Object.hasOwn(additions, branch) && retainedFields(fields, additions[branch]),
		);
	});
}

/** 제거·표현/대상/경로 재해석이면 새 세대가 필요하다. 호환 추가 및 required/max/enum만 바뀌면 기존 세대다. */
export function invalidatesEpoch(previousSemantic: string, nextSemantic: string): boolean {
	try {
		const previous = JSON.parse(previousSemantic) as Meaning;
		const next = JSON.parse(nextSemantic) as Meaning;
		return (previous.body && !next.body) || !retainedFields(previous.fields, next.fields);
	} catch {
		return true;
	}
}
