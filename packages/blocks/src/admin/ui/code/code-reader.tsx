"use client";

import type { EditorCodeBlockProps } from "@monti-cms/admin";
import { CodeEditorFrame } from "@monti-cms/ui";
import { Fragment, useEffect, useMemo, useRef } from "react";
import { nameToken } from "../../../code/links";
import { resolveCodeBlock } from "../../../code/notation/resolve";
import type { CodeColors, CodeToken, ResolvedCodeBlock } from "../../../code/types";
import { COLLAPSE } from "../../../code/values";
import { type CodeLineView, codeViewOf } from "../../../react/model/code-view";
import { CODE_LEAVES, SiteMarkContext } from "../../../react/ui/code-leaves";
import { drawPieces } from "../../../react/ui/code-pieces";
import { useCodeColors } from "../../../react/ui/use-code-colors";
import { readableToken } from "../../model/code-contrast";
import { foldsIn } from "../../model/code-lines";
import { groundOf, isDimmed, waveOf } from "../../model/code-look";
import { cutAtMarks, siteRanges, withSiteMarks } from "../../model/code-site-marks";
import { useRevealed } from "../use-revealed";
import { CodeBody, CodeHead } from "./code-body";
import { announceReader } from "./drawn-readers";
import { useFolds } from "./use-folds";

export interface CodeReaderProps
	extends Pick<EditorCodeBlockProps, "block" | "body" | "parentType" | "renderMark" | "children"> {
	open: () => Promise<CodeColors>;
}

/** 그릴 줄들. 문법 색은 줄의 바탕에서 읽히는 색이고, 사이트의 마크가 걸린 조각은 따로 묶여 있다. */
function drawnLines(source: ResolvedCodeBlock, painted: readonly CodeToken[][] | undefined): CodeLineView[] {
	const { code, lines, content } = source;
	const marks = siteRanges(content);
	const tokens = code.split("\n").map((text, line) => {
		const colors = isDimmed(lines, line) ? undefined : painted?.[line];
		const ground = groundOf(lines, null, line);
		return cutAtMarks(colors?.map((token) => readableToken(token, ground)) ?? [{ text }], marks[line] ?? []);
	});
	// 접기는 줄 번호 칸이 맡으므로 줄을 묶지 않는다.
	const { parts } = codeViewOf({ ...source, lines: lines.filter(({ name }) => name !== COLLAPSE) }, tokens);
	return (parts as CodeLineView[]).map((line, index) => ({
		...line,
		pieces: withSiteMarks(line.pieces, marks[index] ?? []),
	}));
}

/** 읽기만 하는 코드 블록. 표기를 모두 푼 코드를 그리고, 접은 줄과 글자 · 툴팁은 블로그처럼 여닫는다. */
export function CodeReader({ block, body, parentType, renderMark, open, children }: CodeReaderProps) {
	const source = useMemo(() => resolveCodeBlock(block), [block]);
	const { code, language, lines, lineNumbers } = source;
	const painted = useCodeColors(code, language, undefined, open);
	const folds = useFolds(foldsIn(lines), null);
	const all = useMemo(() => drawnLines(source, painted), [source, painted]);
	const frame = useRef<HTMLDivElement>(null);
	useRevealed(frame, (target) => {
		const line = Number(target.closest<HTMLElement>("[data-line]")?.dataset.line ?? 0) - 1;
		folds.reveal({ start: line, end: line + 1 });
	});
	useEffect(() => {
		if (source) announceReader();
	}, [source]);
	return (
		<CodeEditorFrame
			ref={frame}
			data-code-block={block.id}
			data-code-scope={body.scope}
			head={<CodeHead source={source} parentType={parentType} copies />}
		>
			<CodeBody lineCount={all.length} effects={lines} folds={folds} numbers={lineNumbers} readOnly>
				<SiteMarkContext value={renderMark}>
					<code>
						{/* 접은 줄도 숨긴 채 남겨, 글의 코드 연결이 찾아 펼칠 수 있다. */}
						{all.map(({ number, anchors, pieces }) => {
							const hidden = folds.isHidden(number - 1) ? "" : undefined;
							return (
								<Fragment key={number}>
									{number > 1 ? <span data-code-hidden={hidden}>{"\n"}</span> : null}
									<span
										className="monti-block-code-row"
										data-line={number}
										data-anchor={anchors.map(nameToken).join(" ") || undefined}
										data-code-hidden={hidden}
										data-code-wavy={waveOf(lines, number - 1)}
									>
										{drawPieces(pieces, CODE_LEAVES)}
									</span>
								</Fragment>
							);
						})}
					</code>
				</SiteMarkContext>
			</CodeBody>
			{/* 편집기의 글 칸은 자리가 없으면 상자 밖에 그대로 나온다. 표기를 풀지 않은 글이라 숨긴다. */}
			<div hidden>{children}</div>
		</CodeEditorFrame>
	);
}
