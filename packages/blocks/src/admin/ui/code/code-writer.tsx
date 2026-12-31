"use client";

import type { EditorCodeBlockProps } from "@monti-cms/admin";
import { Anchored, CodeEditorFrame } from "@monti-cms/ui";
import { useMemo, useRef, useState } from "react";
import type { CodeBlockSettings, CodeColors, LineEffect } from "../../../code/types";
import { readDraft, screenEffects, sourceLines, writeAttrs } from "../../model/code-draft";
import { type CodeLines, foldsIn, linesOf } from "../../model/code-lines";
import { CodeBody, CodeHead } from "./code-body";
import { CodeTools, type ToolName } from "./code-tools";
import { LanguagePicker } from "./language-picker";
import { LineMenu } from "./line-menu";
import { ToolPanel } from "./tool-panel";
import { useCodePaint } from "./use-code-paint";
import { useFolds } from "./use-folds";
import { NUMBER, useLinePicks } from "./use-line-picks";
import { useShownTools } from "./use-shown-tools";

export interface CodeWriterProps {
	host: EditorCodeBlockProps;
	settings: CodeBlockSettings;
	open: () => Promise<CodeColors>;
}

/** 코드가 줄어 없어진 줄은 고른 줄에서 뺀다. */
function fitted({ start, end }: CodeLines, count: number): CodeLines {
	const first = Math.min(start, count - 1);
	return { start: first, end: Math.max(first + 1, Math.min(end, count)) };
}

/** 편집기의 글 칸에 그리는 코드 블록. 읽기만 할 때는 도구 없이 그린다. */
export function CodeWriter({ host, settings, open }: CodeWriterProps) {
	const { block, code, selection, parentType, readOnly, children } = host;
	const frame = useRef<HTMLDivElement>(null);
	const languageButton = useRef<HTMLButtonElement>(null);
	const linesButton = useRef<HTMLButtonElement>(null);
	const [opened, setOpened] = useState<ToolName | null>(null);
	/** 줄 효과 판을 닫으면 초점이 돌아갈 곳. 줄 번호로 열었으면 본문이다. */
	const returnsToButton = useRef(false);

	const draft = useMemo(() => readDraft(block, code), [block, code]);
	const effects = useMemo(() => screenEffects(draft), [draft]);
	const lineCount = draft.lines.length;
	const caret = selection && linesOf(code, selection);
	const folds = useFolds(foldsIn(effects), caret);
	useCodePaint({ host, draft, effects, closed: folds.closed, open });
	const { isShown, hover, tools } = useShownTools(frame, selection !== null);

	const picks = useLinePicks(frame, () => {
		returnsToButton.current = false;
		setOpened("lines");
	});
	const { setPicked, picking, numberProps } = picks;
	const picked = opened === "lines" || picking ? picks.picked && fitted(picks.picked, lineCount) : null;
	const openTool = (name: ToolName, isOpen: boolean) => {
		if (name === "lines" && isOpen) {
			returnsToButton.current = true;
			setPicked(caret ?? { start: 0, end: 1 });
		}
		setOpened((current) => (isOpen ? name : current === name ? null : current));
	};
	const focusBody = () =>
		frame.current?.closest<HTMLElement>('[contenteditable="true"]')?.focus({ preventScroll: true });

	const changeLines = (lines: LineEffect[]) => {
		if (!picked) return;
		const kept = sourceLines(draft, picked);
		// 표기를 풀면 지시자만 있던 줄이 사라져 고른 줄이 위로 올라간다.
		if (writeAttrs(host, draft, { lines }) && draft.isRaw) setPicked(kept);
	};
	const lastPicked = () =>
		[...(frame.current?.querySelectorAll<HTMLElement>(NUMBER) ?? [])].findLast(
			({ dataset }) => picked !== null && Number(dataset.line) <= picked.end,
		);
	const isTool = (button: HTMLButtonElement | null) => (target: Element) => button?.contains(target) === true;
	return (
		<>
			<CodeEditorFrame
				ref={frame}
				{...(readOnly ? null : hover)}
				head={<CodeHead source={draft.source} parentType={parentType} copies={readOnly} />}
			>
				<CodeBody
					lineCount={lineCount}
					effects={effects}
					folds={folds}
					numbers={draft.source.lineNumbers}
					readOnly={readOnly}
					picked={picked}
					picking={picking}
					numberProps={readOnly ? undefined : numberProps}
				>
					{children}
				</CodeBody>
			</CodeEditorFrame>
			{!readOnly && (isShown || opened !== null) ? (
				<Anchored anchor={frame.current} place="selection-above">
					<div {...tools}>
						<CodeTools {...{ host, draft, settings, opened, languageButton, linesButton }} onOpen={openTool} />
					</div>
				</Anchored>
			) : null}
			{opened === "language" ? (
				<ToolPanel
					anchor={languageButton.current}
					keeps={isTool(languageButton.current)}
					onClose={(restores) => {
						setOpened(null);
						if (restores) languageButton.current?.focus();
					}}
				>
					<LanguagePicker
						languages={settings.languages}
						current={draft.source.language ?? ""}
						onPick={(language) => {
							host.setAttrs({ language });
							setOpened(null);
							languageButton.current?.focus();
						}}
					/>
				</ToolPanel>
			) : null}
			{opened === "lines" && picked ? (
				<ToolPanel
					anchor={{
						// 줄 번호를 덮지 않아야 Shift로 줄을 더 고를 수 있다.
						spot: () => {
							const { right, top, height } = (lastPicked() ?? frame.current ?? document.body).getBoundingClientRect();
							return { left: right, top, height };
						},
						context: frame.current ?? undefined,
					}}
					keeps={(target) =>
						isTool(linesButton.current)(target) ||
						(target.closest(NUMBER) !== null && frame.current?.contains(target) === true)
					}
					onClose={(restores) => {
						setOpened(null);
						if (!restores) return;
						if (returnsToButton.current) linesButton.current?.focus();
						else focusBody();
					}}
				>
					<LineMenu
						picked={picked}
						lines={sourceLines(draft, picked)}
						effects={draft.source.lines}
						settings={settings}
						onChange={changeLines}
					/>
				</ToolPanel>
			) : null}
		</>
	);
}
