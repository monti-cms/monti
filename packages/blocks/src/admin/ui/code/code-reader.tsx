"use client";

import type { EditorCodeBlockProps } from "@monti-cms/admin";
import { CodeEditorFrame } from "@monti-cms/ui";
import { Fragment, useMemo } from "react";
import { resolveCodeBlock } from "../../../code/notation/resolve";
import type { CodeColors } from "../../../code/types";
import { COLLAPSE, isTextEffect } from "../../../code/values";
import { type CodeLineView, codeViewOf } from "../../../react/model/code-view";
import { CodeFold, CodeTip } from "../../../react/ui/code-leaves";
import { drawPieces } from "../../../react/ui/code-pieces";
import { useCodeColors } from "../../../react/ui/use-code-colors";
import { foldsIn } from "../../model/code-lines";
import { isDimmed, waveOf } from "../../model/code-paint";
import { CodeBody, CodeHead } from "./code-body";
import { useFolds } from "./use-folds";

/** 사이트가 더한 마크가 걸린 코드인지. 그 모양은 사이트의 컴포넌트가 정하므로 편집기의 글 칸에 그린다. */
export const hasSiteMark = ({ content = [] }: EditorCodeBlockProps["block"]): boolean =>
	content.some((part) => part.type === "text" && part.marks?.some(({ type }) => !isTextEffect(type)));

const LEAVES = { Fold: CodeFold, Tip: CodeTip };

export interface CodeReaderProps extends Pick<EditorCodeBlockProps, "block" | "parentType" | "children"> {
	open: () => Promise<CodeColors>;
}

/** 읽기만 하는 코드 블록. 표기를 모두 푼 코드를 그리고, 접은 줄과 글자 · 툴팁은 블로그처럼 여닫는다. */
export function CodeReader({ block, parentType, open, children }: CodeReaderProps) {
	const source = useMemo(() => resolveCodeBlock(block), [block]);
	const { code, language, lines, lineNumbers } = source;
	const painted = useCodeColors(code, language, undefined, open);
	const folds = useFolds(foldsIn(lines), null);
	const { parts, lineCount } = useMemo(() => {
		const plain = code.split("\n").map((text, line) => (isDimmed(lines, line) ? [{ text }] : (painted?.[line] ?? [])));
		// 접기는 줄 번호 칸이 맡으므로 줄을 묶지 않는다.
		return codeViewOf({ ...source, lines: lines.filter(({ name }) => name !== COLLAPSE) }, plain);
	}, [source, code, lines, painted]);
	const rows = (parts as CodeLineView[]).filter(({ number }) => !folds.isHidden(number - 1));
	return (
		<CodeEditorFrame head={<CodeHead source={source} parentType={parentType} copies />}>
			<CodeBody lineCount={lineCount} effects={lines} folds={folds} numbers={lineNumbers} readOnly>
				<code>
					{rows.map(({ number, pieces }, index) => (
						<Fragment key={number}>
							{index > 0 ? "\n" : null}
							<span data-code-wavy={waveOf(lines, number - 1)}>{drawPieces(pieces, LEAVES)}</span>
						</Fragment>
					))}
				</code>
			</CodeBody>
			{/* 편집기의 글 칸은 자리가 없으면 상자 밖에 그대로 나온다. 표기를 풀지 않은 글이라 숨긴다. */}
			<div hidden>{children}</div>
		</CodeEditorFrame>
	);
}
