import { isDeepStrictEqual } from "node:util";
import { MontiError } from "../../engine/errors";
import type { CollectionSchema, FieldSchema, Schema } from "../../engine/types";

export type ExpectedSchema =
	| { locales: string[]; collections?: Schema["collections"] }
	| { locales?: string[]; collections: Schema["collections"] };

/** 키 순서가 스키마의 일부인 목록만 순서쌍 배열로 바꾼다. */
function ordered<T>(items: Record<string, T>, normalize: (item: T) => unknown): [string, unknown][] {
	return Object.entries(items).map(([key, item]) => [key, normalize(item)]);
}

/** 개별 정의의 속성 순서는 무시하고 `undefined`만 생략한다. */
function definition(value: object): Record<string, unknown> {
	return Object.fromEntries(Object.entries(value).filter(([, property]) => property !== undefined));
}

function normalizeField(field: FieldSchema): Record<string, unknown> {
	if (field.type !== "conditional") return definition(field);
	return { ...definition(field), options: ordered(field.options, normalizeFields) };
}

/** 컬렉션과 조건부 분기 모두 그 안의 필드 순서를 보존한다. */
function normalizeFields({ fields, ...metadata }: CollectionSchema): Record<string, unknown> {
	return { ...definition(metadata), fields: ordered(fields, normalizeField) };
}

/** 잠금 획득 직후의 현재 스키마에서 호출자가 기준으로 넘긴 부분만 비교한다. */
export function rejectStale(expected: ExpectedSchema | undefined, current: Schema): void {
	if (expected === undefined) return;
	const { locales, collections } = expected;
	if (
		(locales !== undefined && !isDeepStrictEqual(locales, current.locales)) ||
		(collections !== undefined &&
			!isDeepStrictEqual(ordered(collections, normalizeFields), ordered(current.collections, normalizeFields)))
	) {
		throw new MontiError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
}
