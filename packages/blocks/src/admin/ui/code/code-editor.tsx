"use client";

import type { EditorCodeBlockConfig, EditorCodeBlockProps } from "@monti-cms/admin";
import { codeHighlighter } from "../../../code/highlight";
import { moveLineEffects, moveLineRules } from "../../../code/move";
import { codeBlockSettings } from "../../../code/settings";
import { CodeRuleShape, LineEffectShape } from "../../../code/shape";
import type { CodeBlockConfig, CodeColors } from "../../../code/types";
import { settleFirstMark } from "../../model/code-draft";
import { CodeReader, hasSiteMark } from "./code-reader";
import { CodeWriter } from "./code-writer";

type TextEdit = Parameters<NonNullable<EditorCodeBlockConfig["onTextEdit"]>>[0];

/** 글을 고친 만큼 줄 효과와 한 줄 규칙을 옮긴다. 아직 표기를 풀지 않은 블록은 표기가 글과 함께 움직인다. */
function followText({ before, from, to, inserted, attrs }: TextEdit) {
	const lines = LineEffectShape.array().safeParse(attrs.lines).data;
	const rules = CodeRuleShape.array().safeParse(attrs.rules).data;
	if (!lines && !rules) return null;
	return {
		...(lines ? { lines: moveLineEffects(lines, before, from, to, inserted) } : {}),
		...(rules ? { rules: moveLineRules(rules, before, from, to, inserted) } : {}),
	};
}

/** 사이트의 코드 블록 설정으로 본문의 코드 편집기를 만든다. `<MontiAdmin />`의 `codeEditor`에 그대로 넘길 수 있다. */
export function createCodeEditor(config: CodeBlockConfig = {}): EditorCodeBlockConfig {
	const settings = codeBlockSettings(config);
	let colors: Promise<CodeColors> | undefined;
	/** 본문의 코드 블록이 함께 쓰는 하이라이터. 열지 못하면 다음에 다시 연다. */
	const open = () => {
		colors ??= codeHighlighter(config, { lazy: true }).catch((error: unknown) => {
			colors = undefined;
			throw error;
		});
		return colors;
	};
	const Editor = (props: EditorCodeBlockProps) =>
		props.readOnly && !hasSiteMark(props.block) ? (
			<CodeReader block={props.block} parentType={props.parentType} open={open}>
				{props.children}
			</CodeReader>
		) : (
			<CodeWriter host={props} settings={settings} open={open} />
		);
	return { Editor, onTextEdit: followText, onFirstMark: settleFirstMark };
}

/** 기본 설정의 코드 편집기. */
export const codeEditor = createCodeEditor();
