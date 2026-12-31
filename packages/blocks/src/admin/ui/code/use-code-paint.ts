"use client";

import type { EditorCodeBlockProps } from "@monti-cms/admin";
import { useEffect, useMemo } from "react";
import type { CodeColors, LineEffect } from "../../../code/types";
import { useCodeColors } from "../../../react/ui/use-code-colors";
import { type CodeDraft, screenRules } from "../../model/code-draft";
import type { CodeLines } from "../../model/code-lines";
import { decorationsOf } from "../../model/code-paint";

export interface CodePaintInput {
	host: Pick<EditorCodeBlockProps, "block" | "setDecorations">;
	draft: CodeDraft;
	/** 화면의 줄에서 센 줄 효과. */
	effects: readonly LineEffect[];
	/** 줄 번호로 고른 줄들. */
	picked: CodeLines | null;
	/** 닫은 접기들. */
	closed: readonly LineEffect[];
	open: () => Promise<CodeColors>;
}

/** 문법 색과 규칙, 닫은 접기를 본문의 글자 위에 덧그린다. */
export function useCodePaint({ host, draft, effects, picked, closed, open }: CodePaintInput): void {
	const { block, setDecorations } = host;
	const { code, source, lines } = draft;
	const painted = useCodeColors(code, source.language, undefined, open);
	const closedAt = closed.map(({ start, end }) => `${start}-${end}`).join();
	const { start, end } = picked ?? {};
	const decorations = useMemo(() => {
		const isClosed = ({ name, start, end }: LineEffect) =>
			name === "collapse" && closedAt.split(",").includes(`${start}-${end}`);
		return decorationsOf({
			code,
			painted,
			effects,
			picked: start === undefined || end === undefined ? null : { start, end },
			rules: screenRules(draft),
			isDirective: (line) => lines[line] === null,
			closed: effects.filter(isClosed),
		});
	}, [code, painted, effects, start, end, draft, lines, closedAt]);
	const { language } = block.attrs ?? {};
	useEffect(() => {
		setDecorations(decorations, { code, language: typeof language === "string" ? language : null });
	}, [setDecorations, decorations, code, language]);
}
