import type { Block } from "@monti-cms/core";
import type { CodeTextEffect } from "./values";

/** 블록의 글 한 조각. */
export type Inline = NonNullable<Block["content"]>[number];
/** 글 조각에 붙은 마크. */
export type Mark = NonNullable<Extract<Inline, { type: "text" }>["marks"]>[number];

/** `start`번째 줄부터 `end`번째 줄 앞까지 걸린 효과. 줄은 0부터 센다. */
export interface LineEffect {
	name: string;
	start: number;
	end: number;
	attrs?: { open?: true; id?: string };
}

/** 정규식으로 찾은 글자에 효과를 주는 규칙. 코드 전체(`document`)나 한 줄(`line`)에서 찾는다. */
export interface CodeRule {
	scope: "document" | "line";
	line?: number;
	name: CodeTextEffect;
	pattern: string;
	flags: string;
	attrs?: { open?: true; text?: string };
}

/** 코드에서 `from`번째 글자부터 `to`번째 글자 앞까지. */
export interface CodeRange {
	from: number;
	to: number;
}

/** 코드의 한 범위에 걸린 글자 효과. */
export interface TextEffectRange extends CodeRange {
	name: string;
	attrs?: Record<string, unknown>;
}

/** 표기와 메타를 모두 풀어 그릴 준비가 된 코드 블록. */
export interface ResolvedCodeBlock {
	/** 지시자를 뺀 코드. */
	code: string;
	language?: string;
	title?: string;
	lineNumbers: boolean;
	/** Monti가 읽지 않는 메타. */
	meta?: string;
	lines: LineEffect[];
	rules: CodeRule[];
	content: Inline[];
}

/** 한 언어의 주석을 여닫는 글자. */
export interface CommentSyntax {
	prefix: string;
	postfix: string;
}

/** 마크다운의 코드 펜스. */
export interface CodeFence {
	lang?: string | null;
	meta?: string | null;
	value: string;
}

/** 한 줄에서 색이 같은 조각. */
export interface CodeToken {
	text: string;
	light?: string;
	dark?: string;
	/** Shiki의 글꼴 표시. 1은 기울임, 2는 굵게. */
	fontStyle?: number;
}

/** 라이트와 다크 테마의 이름. */
export interface CodeThemes {
	light: string;
	dark: string;
}

/** 코드를 색칠하는 하이라이터. */
export interface CodeColors {
	/** 줄마다의 조각. 불러오지 않은 언어는 색 없는 조각이다. */
	lines: (code: string, language: string | undefined) => CodeToken[][];
	/** 불러온 언어인지. */
	has: (language: string | undefined) => boolean;
	/** 언어를 불러온다. 모르는 언어거나 불러오지 못하면 `false`다. */
	load: (language: string) => Promise<boolean>;
	themes: CodeThemes;
}

/** 사이트가 쓰는 줄 효과. */
export interface CodeLineEffectDefinition {
	name: string;
	label: string;
}

/** 편집기가 내놓는 도구. */
export interface CodeTools {
	rules: boolean;
	fold: boolean;
	tooltip: boolean;
	textStyles: boolean;
	links: boolean;
}

/** 사이트의 코드 블록 설정. 적지 않은 것은 기본값을 따른다. */
export interface CodeBlockConfig {
	/** Shiki 테마의 이름. */
	themes?: Readonly<CodeThemes>;
	/** Shiki 언어의 이름. */
	languages?: readonly string[];
	/** `false`인 도구는 편집기가 내놓지 않는다. */
	tools?: Partial<CodeTools>;
	/** 편집기가 내놓지 않을 줄 효과의 이름. */
	omitLineEffects?: readonly string[];
	/** 더할 줄 효과. 기본 효과와 이름이 같으면 그것을 덮어쓴다. */
	lineEffects?: readonly CodeLineEffectDefinition[];
}

/** 모든 값을 채운 코드 블록 설정. */
export interface CodeBlockSettings {
	themes: Readonly<CodeThemes>;
	languages: string[];
	tools: CodeTools;
	/** 글에 쓸 수 있는 줄 효과 전체. 편집기가 내놓지 않는 것은 `offered`가 `false`다. */
	lineEffects: (CodeLineEffectDefinition & { offered: boolean })[];
}

/** 글의 코드 연결. */
export interface CodeRefTarget {
	block: string;
	anchor: string;
}

/** 코드 연결이 닿는 코드 블록과 줄. */
export interface ResolvedCodeRef extends CodeRefTarget {
	start: number;
	end: number;
}

/** 연결이 부를 수 있는 코드 블록 하나. */
export interface CodeRefBlock {
	id: string;
	anchors: ReadonlyMap<string, { start: number; end: number }>;
}

export interface CodeRefOptions {
	/** 원문 블록의 `id`를 번역본 블록의 `id`로 잇는 표. */
	blockLinks?: Readonly<Record<string, string>>;
}
