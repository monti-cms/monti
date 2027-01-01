import type { Field } from "../../../data/types.ts";

// 스키마 필드 칸이 값을 읽고 고치는 계산. 글 편집과 설정의 폼 미리보기가 함께 쓴다.

/** 조건부 필드 값 모양(`core` `ConditionalValue`와 동일). */
export interface ConditionalFieldValue {
	option: string;
	fields: Record<string, unknown>;
}

/** 조건부 필드의 분기를 바꾸거나 비운다. 이전 분기의 하위 필드 값은 남기지 않는다. */
export function changeConditionalOption(nextOption: string | null | undefined): ConditionalFieldValue | undefined {
	if (!nextOption) return undefined;
	return { option: nextOption, fields: {} };
}

/** 조건부 필드의 원문에서 `option`에 딸린 하위 값. 원문이 다른 선택지를 골랐으면 이름이 같은 칸이 있어도 없는 것으로 본다. */
export function sourceBranchValues(source: unknown, option: string): Record<string, unknown> | undefined {
	const chosen = source as ConditionalFieldValue | null | undefined;
	return chosen?.option === option ? chosen.fields : undefined;
}

/** 번역의 빈 글자 칸에 자리 표시로 보일 원문 값: 비어 있지 않은 `text` 필드만. */
export function sourcePlaceholders(
	fields: Record<string, Field>,
	source: Record<string, unknown> | undefined,
): Record<string, string> {
	const texts = Object.entries(fields).flatMap(([key, field]) => {
		const value = field.type === "text" ? source?.[key] : undefined;
		return typeof value === "string" && value !== "" ? [[key, value] as const] : [];
	});
	return Object.fromEntries(texts);
}
