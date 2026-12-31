import type { MarkDefinition } from "@monti-cms/core";
import { type EditorMarkConfigs, type MarkScope, markScope } from "../../../shared/lib/editor-marks.ts";
import { decodeName, encodeName, isUsableName } from "./custom-names.ts";

// 사이트가 넘긴 맞춤 마크 정의에서 편집기가 다룰 수 있는 것만 고르고, 정의마다 겹치지 않는 편집 마크 이름을 준다.

/** 서식 막대에서 켜고 끄는 내장 마크. */
export const FORMAT_MARKS = ["bold", "italic", "underline", "strike", "code", "sup", "sub"] as const;

const BUILT_IN = new Set<string>([...FORMAT_MARKS, "link"]);

/** 코드 블록 안에서 걸 수 있는 내장 마크. */
const CODE_FORMATS = ["bold", "italic", "strike", "underline"] as const;

/** 편집기가 다루는 맞춤 마크 하나. `scope`는 `editorMarks`에 적은 걸 수 있는 곳이고, 없으면 `"prose"`다. */
export interface SiteMark extends MarkDefinition {
	scope?: MarkScope;
}

/** `type`으로 찾는 맞춤 마크 정의들. */
export type MarkRegistry = ReadonlyMap<string, SiteMark>;

export const NO_CUSTOM_MARKS: MarkRegistry = new Map();

/** 정의 목록을 편집기가 쓸 묶음으로 바꾼다. 같은 `type`이면 core처럼 뒤 정의를 쓴다. 걸 수 있는 곳은 `configs`에서 온다. */
export const markRegistry = (definitions: readonly MarkDefinition[] = [], configs?: EditorMarkConfigs): MarkRegistry =>
	new Map(
		definitions
			.filter(({ type }) => isUsableName(type) && !BUILT_IN.has(type))
			.map((each) => {
				const scope = markScope(configs, each.type);
				return [each.type, scope === "prose" ? each : { ...each, scope }];
			}),
	);

/** 코드 블록 밖의 글에 걸 수 있는 맞춤 마크인지. */
export const isProseMark = ({ scope = "prose" }: SiteMark): boolean => scope !== "code";

/** 코드 블록 안의 글자에 걸 수 있는 맞춤 마크인지. */
const isCodeMark = ({ scope = "prose" }: SiteMark): boolean => scope !== "prose";

/** 코드 블록 안에 걸 수 있는 마크의 `type`들. */
export const codeMarkTypes = (marks: MarkRegistry): readonly string[] => [
	...CODE_FORMATS,
	...[...marks.values()].filter(isCodeMark).map(({ type }) => type),
];

/** 코드 블록 밖의 글에 걸 수 있는 맞춤 마크의 `type`들. */
export const proseMarkTypes = (marks: MarkRegistry): readonly string[] =>
	[...marks.values()].filter(isProseMark).map(({ type }) => type);

/** 코드 블록이 담을 수 있는 저장된 마크인지. 편집기가 모르는 마크는 원형 그대로 담고, 링크처럼 아는 마크는 걸 수 있는 것만 담는다. */
export const fitsCode = (marks: MarkRegistry, type: string): boolean =>
	codeMarkTypes(marks).includes(type) || !(BUILT_IN.has(type) || marks.has(type));

const PREFIX = "customMark_";

/** 맞춤 마크의 편집 마크 이름. */
export const customMarkName = (type: string): string => PREFIX + encodeName(type);

/** 편집기가 모르는 마크를 원형 그대로 담는 편집 마크. */
const RAW_MARK = "montiRawMark";

/** 마크 `type`의 편집 마크 이름. 내장 마크는 이름이 같다. */
export const editorMarkName = (marks: MarkRegistry, type: string): string =>
	marks.has(type) ? customMarkName(type) : type;

/** 편집 마크 이름이 가리키는 맞춤 마크의 `type`. 맞춤 마크가 아니면 `null`이다. */
export const customMarkOf = (name: string): string | null =>
	name.startsWith(PREFIX) ? decodeName(name.slice(PREFIX.length)) : null;

/** 저장된 마크 하나(`{ type, ...속성 }`)가 등록된 정의에 맞는지. 등록되지 않은 마크는 검사하지 않는다. */
export function fitsDefinition(marks: MarkRegistry, { type, ...attrs }: { type: string }): boolean {
	return marks.get(type)?.attrs?.safeParse(attrs).success ?? true;
}

/** 글 블록(문단 · 제목 · 표 칸 · 각주 · 글을 담는 맞춤 블록) 노드에 적는 마크 목록. */
export const proseMarkNames = (marks: MarkRegistry): string =>
	[...BUILT_IN, RAW_MARK, ...proseMarkTypes(marks).map(customMarkName)].join(" ");

/** 코드 블록 노드에 적는 마크 목록. */
export const codeMarkNames = (marks: MarkRegistry): string =>
	[...codeMarkTypes(marks).map((type) => editorMarkName(marks, type)), RAW_MARK].join(" ");
