import type { Field } from "../../data/types.ts";

/** 컬렉션에서 글 대표 제목으로 쓰는 최상위 `text` 필드 키(`title` → `name` → 첫 `text` 필드). core `titleColumn`과 같은 규칙이다. */
export function representativeTextFieldKey(fields: Record<string, Field> | undefined): string | undefined {
	if (!fields) return undefined;
	if (fields.title?.type === "text") return "title";
	if (fields.name?.type === "text") return "name";
	for (const [key, field] of Object.entries(fields)) {
		if (field.type === "text") return key;
	}
	return undefined;
}

/** 컬렉션 스키마의 대표 `text` 필드 값. 대표 필드가 없거나 문자열이 아니면 빈 문자열을 돌려준다. */
export function representativeTextValue(
	values: Record<string, unknown>,
	fields: Record<string, Field> | undefined,
): string {
	const key = representativeTextFieldKey(fields);
	if (key === undefined) return "";
	const raw = values[key];
	return typeof raw === "string" ? raw : "";
}
