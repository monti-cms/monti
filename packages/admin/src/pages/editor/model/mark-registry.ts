import type { MarkDefinition } from "@monti-cms/core";
import { decodeName, encodeName, isUsableName } from "./custom-names.ts";

// 사이트가 넘긴 맞춤 마크 정의에서 편집기가 다룰 수 있는 것만 고르고, 정의마다 겹치지 않는 편집 마크 이름을 준다.

/** 서식 막대에서 켜고 끄는 내장 마크. */
export const FORMAT_MARKS = ["bold", "italic", "underline", "strike", "code", "sup", "sub"] as const;

const BUILT_IN = new Set<string>([...FORMAT_MARKS, "link"]);

/** `type`으로 찾는 맞춤 마크 정의들. */
export type MarkRegistry = ReadonlyMap<string, MarkDefinition>;

export const NO_CUSTOM_MARKS: MarkRegistry = new Map();

/** 정의 목록을 편집기가 쓸 묶음으로 바꾼다. 같은 `type`이면 core처럼 뒤 정의를 쓴다. */
export const markRegistry = (definitions: readonly MarkDefinition[] = []): MarkRegistry =>
	new Map(definitions.filter(({ type }) => isUsableName(type) && !BUILT_IN.has(type)).map((each) => [each.type, each]));

const PREFIX = "customMark_";

/** 맞춤 마크의 편집 마크 이름. */
export const customMarkName = (type: string): string => PREFIX + encodeName(type);

/** 편집 마크 이름이 가리키는 맞춤 마크의 `type`. 맞춤 마크가 아니면 `null`이다. */
export const customMarkOf = (name: string): string | null =>
	name.startsWith(PREFIX) ? decodeName(name.slice(PREFIX.length)) : null;

/** 저장된 마크 하나(`{ type, ...속성 }`)가 등록된 정의에 맞는지. 등록되지 않은 마크는 검사하지 않는다. */
export function fitsDefinition(marks: MarkRegistry, { type, ...attrs }: { type: string }): boolean {
	return marks.get(type)?.attrs?.safeParse(attrs).success ?? true;
}
