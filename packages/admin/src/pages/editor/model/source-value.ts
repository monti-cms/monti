import type { Field } from "../../../data/types.ts";
import type { ConditionalFieldValue } from "./editor-model.ts";

// 원문 필드 값을 사람이 읽을 글로. 칸 아래의 `원문`과 바뀐 원문의 비교가 함께 쓴다.

/** 값을 글로 바꿀 때 바깥에서 받는 것: 화면의 말과, 가리키는 글 · 파일의 이름. */
export interface SourceValueWords {
	yes: string;
	no: string;
	empty: string;
	missingEntry: string;
	missingMedia: string;
	date: (value: Date) => string;
	/** 관계 글의 제목, 글 id로. */
	entryTitles: ReadonlyMap<string, string>;
	/** 미디어 파일의 이름, 파일 id로. */
	mediaNames: ReadonlyMap<string, string>;
}

const isBlank = (value: unknown) =>
	value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);

function dateText(value: unknown, date: SourceValueWords["date"]): string {
	const parsed = new Date(String(value));
	return Number.isNaN(parsed.getTime()) ? String(value) : date(parsed);
}

/** 고른 선택지와, 채워진 하위 칸마다 `이름: 값`. */
function conditionalText(
	options: Extract<Field, { type: "conditional" }>["options"],
	value: unknown,
	words: SourceValueWords,
): string {
	const { option, fields } = value as ConditionalFieldValue;
	const lines = Object.entries(options[option]?.fields ?? {})
		.filter(([key]) => !isBlank(fields?.[key]))
		.map(([key, field]) => `${field.label ?? key}: ${sourceValueText(field, fields[key], words)}`);
	return [option, ...lines].join(" · ");
}

/** 필드 값 하나의 글. 비었으면 빈 표시, 찾을 수 없는 글이나 파일은 대신하는 말이다. */
export function sourceValueText(field: Field, value: unknown, words: SourceValueWords): string {
	if (isBlank(value)) return words.empty;
	switch (field.type) {
		case "boolean":
			return value ? words.yes : words.no;
		case "date":
			return dateText(value, words.date);
		case "relation":
			return listOf(value)
				.map((id) => words.entryTitles.get(String(id)) ?? words.missingEntry)
				.join(", ");
		case "media":
			return listOf(value)
				.map((id) => words.mediaNames.get(String(id)) ?? words.missingMedia)
				.join(", ");
		case "conditional":
			return conditionalText(field.options, value, words);
		default:
			return listOf(value).map(String).join(", ");
	}
}

/** 필드 값이 가리키는 미디어 id들(조건부 하위 칸 포함). */
export function mediaIdsInValue(field: Field, value: unknown): string[] {
	if (isBlank(value)) return [];
	if (field.type === "media") return listOf(value).map(String);
	if (field.type !== "conditional") return [];
	const { option, fields } = value as ConditionalFieldValue;
	return Object.entries(field.options[option]?.fields ?? {}).flatMap(([key, sub]) =>
		mediaIdsInValue(sub, fields?.[key]),
	);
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
