"use client";

import {
	CodeAside,
	CodeBlockActions,
	CodeBlockCopyButton,
	CodeBlockLanguage,
	CodeBlockTitle,
	CodeEditorArea,
	CodeGround,
	type CodeLineTone,
	CodeNumber,
	type CodeNumberProps,
} from "@monti-cms/ui";
import type { ReactNode } from "react";
import { languageName } from "../../../code/highlight";
import type { LineEffect, ResolvedCodeBlock } from "../../../code/types";
import { COLLAPSE } from "../../../code/values";
import { type CodeLines, foldsIn } from "../../model/code-lines";
import { isDimmed } from "../../model/code-paint";
import type { Folds } from "./use-folds";

/** 언어를 정하지 않은 코드. */
export const PLAIN_TEXT = "일반 텍스트";

export interface CodeHeadProps {
	source: ResolvedCodeBlock;
	/** 탐색기 안에서는 탐색기가 파일 경로를 보인다. */
	parentType: string | null;
	/** 읽기만 할 때 머리 줄에 서는 복사 버튼. */
	copies: boolean;
}

/** 머리 줄: 언어와 파일 이름. */
export function CodeHead({ source, parentType, copies }: CodeHeadProps) {
	const { code, language, title } = source;
	return (
		<>
			<CodeBlockLanguage readOnly value={language ? languageName(language) : PLAIN_TEXT} />
			{title && parentType !== "codeExplorer" ? <CodeBlockTitle>{title}</CodeBlockTitle> : null}
			{copies ? (
				<CodeBlockActions>
					<CodeBlockCopyButton value={code} />
				</CodeBlockActions>
			) : null}
		</>
	);
}

/** 한 줄에 효과가 여럿이면 앞의 것을 보인다. */
const TONES: readonly (readonly [effect: string, tone: CodeLineTone])[] = [
	["error", "error"],
	["warning", "warning"],
	["minus", "minus"],
	["plus", "plus"],
	["focus", "focus"],
];

/** 줄 하나의 결과 표시. 사이트가 더한 효과는 강조처럼 보인다. */
function lookOf(effects: readonly LineEffect[], line: number): { tone?: CodeLineTone; mark?: "+" | "−" } {
	const own = effects.filter(({ name, start, end }) => name !== COLLAPSE && start <= line && line < end);
	const names = own.map(({ name }) => name).filter((name) => name !== "anchor");
	const [, known] = TONES.find(([name]) => names.includes(name)) ?? [];
	const tone = known ?? (names.length > 0 ? "neutral" : isDimmed(effects, line) ? "dim" : undefined);
	const mark = names.includes("minus") ? "−" : names.includes("plus") ? "+" : undefined;
	return { ...(tone ? { tone } : {}), ...(mark ? { mark } : {}) };
}

/** 열린 접기에서 첫 줄 아래의 줄인지. 여러 접기가 겹치면 마지막 줄을 앞세운다. */
function edgeOf(folds: readonly LineEffect[], line: number): "mid" | "end" | undefined {
	const inside = folds.filter(({ start, end }) => start < line && line < end);
	if (inside.length === 0) return undefined;
	return inside.some(({ end }) => end === line + 1) ? "end" : "mid";
}

export interface CodeBodyProps {
	lineCount: number;
	effects: readonly LineEffect[];
	folds: Folds;
	numbers: boolean;
	readOnly: boolean;
	/** 줄 번호로 고른 줄들. */
	picked?: CodeLines | null;
	picking?: boolean;
	/** 줄 번호 한 칸에 거는 것들. */
	numberProps?: (line: number) => Pick<CodeNumberProps, "onPointerDown" | "onMouseDown" | "onContextMenu">;
	children: ReactNode;
}

/** 줄 번호 · 줄마다의 바탕 · 접힌 줄의 요약과 코드. 줄은 화면의 줄이다. */
export function CodeBody(props: CodeBodyProps) {
	const { lineCount, effects, folds, numbers, readOnly, picked = null, picking, numberProps, children } = props;
	const all = foldsIn(effects).filter(({ start, end }) => end - start > 1);
	const rows = Array.from({ length: lineCount }, (_, line) => line).filter((line) => !folds.isHidden(line));
	const isPicked = (line: number) => picked !== null && picked.start <= line && line < picked.end;
	return (
		<CodeEditorArea
			picking={picking}
			gutter={rows.map((line) => {
				const fold = all.find(({ start }) => start === line);
				const isOpen = folds.isOpen(line);
				return (
					<CodeNumber
						key={line}
						number={line + 1}
						{...lookOf(effects, line)}
						picked={isPicked(line)}
						folds={all.length > 0}
						fold={
							fold && {
								open: isOpen,
								label: `${line + 1}번째 줄부터 ${isOpen ? "접기" : "펼치기"}`,
								onToggle: () => folds.toggle(line),
							}
						}
						edge={edgeOf(all, line)}
						numbersOff={!numbers}
						readOnly={readOnly}
						{...numberProps?.(line)}
					/>
				);
			})}
			grounds={rows.map((line) => (
				<CodeGround key={line} tone={isPicked(line) ? "picked" : lookOf(effects, line).tone} />
			))}
			aside={folds.closed
				.filter(({ start }) => !folds.isHidden(start))
				.map(({ start, end }) => (
					<CodeAside key={start} row={rows.indexOf(start)} onOpen={() => folds.toggle(start)}>
						접힌 {end - start - 1}줄
					</CodeAside>
				))}
		>
			{children}
		</CodeEditorArea>
	);
}
