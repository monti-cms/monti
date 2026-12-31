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
import { useLineFlash } from "./use-line-flash";
import { useLineLinks } from "./use-line-links";
import { NUMBER, useLinePicks } from "./use-line-picks";
import { useShownTools } from "./use-shown-tools";
import { useToolKeys } from "./use-tool-keys";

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

/** 편집기의 글 칸에 그리는, 고칠 수 있는 코드 블록. */
export function CodeWriter({ host, settings, open }: CodeWriterProps) {
	const { block, code, selection, parentType, children } = host;
	const frame = useRef<HTMLDivElement>(null);
	const languageButton = useRef<HTMLButtonElement>(null);
	const headLanguageButton = useRef<HTMLButtonElement>(null);
	const linesButton = useRef<HTMLButtonElement>(null);
	const [opened, setOpened] = useState<ToolName | null>(null);
	const [languageOrigin, setLanguageOrigin] = useState<"bar" | "head">("bar");
	/** 줄 효과 판을 닫으면 초점이 돌아갈 곳. 줄 번호로 열었으면 본문이다. */
	const returnsToButton = useRef(false);

	const draft = useMemo(() => readDraft(block, code), [block, code]);
	const effects = useMemo(() => screenEffects(draft), [draft]);
	const lineCount = draft.lines.length;
	const caret = selection && linesOf(code, selection);
	const folds = useFolds(foldsIn(effects), caret);
	const flash = useLineFlash(frame, draft, folds);
	const { isShown, hover, tools } = useShownTools(frame, selection !== null);
	const focusBody = () =>
		frame.current?.closest<HTMLElement>('[contenteditable="true"]')?.focus({ preventScroll: true });

	const { mode } = host.body;
	const links = useLineLinks({ host, draft, settings });
	const picks = useLinePicks(frame, (lines) => {
		if (mode) {
			if (links.take(lines)) focusBody();
			return;
		}
		returnsToButton.current = false;
		setOpened("lines");
	});
	const { setPicked, picking, numberProps } = picks;
	const picked = opened === "lines" || picking ? picks.picked && fitted(picks.picked, lineCount) : null;
	useCodePaint({ host, draft, effects, picked, closed: folds.closed, open });
	const openTool = (name: ToolName, isOpen: boolean) => {
		if (name === "language" && isOpen) setLanguageOrigin("bar");
		if (name === "lines" && isOpen) {
			returnsToButton.current = true;
			setPicked(caret ?? { start: 0, end: 1 });
		}
		setOpened((current) => (isOpen ? name : current === name ? null : current));
	};
	const toggleHeadLanguage = () => {
		setLanguageOrigin("head");
		setOpened((current) => (current === "language" && languageOrigin === "head" ? null : "language"));
	};
	const activeLanguageButton = languageOrigin === "head" ? headLanguageButton : languageButton;
	const keys = useToolKeys({ frame, hasCaret: selection !== null, hasPanel: opened !== null, onLeave: focusBody });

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
				{...hover}
				head={
					<CodeHead
						source={draft.source}
						parentType={parentType}
						copies={false}
						onTitleCommit={mode === null ? (title) => writeAttrs(host, draft, { title }) : undefined}
						languageButton={headLanguageButton}
						languageOpen={opened === "language" && languageOrigin === "head"}
						onLanguageClick={mode === null ? toggleHeadLanguage : undefined}
					/>
				}
			>
				<CodeBody
					lineCount={lineCount}
					effects={effects}
					folds={folds}
					numbers={draft.source.lineNumbers}
					readOnly={false}
					picked={picked}
					picking={picking}
					pickable={links.isWaiting}
					flash={flash}
					numberProps={numberProps}
				>
					{children}
				</CodeBody>
			</CodeEditorFrame>
			{mode === null && (isShown || opened !== null) ? (
				<Anchored anchor={frame.current} place="selection-above">
					<div {...tools} {...keys}>
						<CodeTools {...{ host, draft, settings, opened, languageButton, linesButton }} onOpen={openTool} />
					</div>
				</Anchored>
			) : null}
			{opened === "language" ? (
				<ToolPanel
					anchor={activeLanguageButton.current}
					keeps={(target) => isTool(languageButton.current)(target) || isTool(headLanguageButton.current)(target)}
					onClose={(restores) => {
						setOpened(null);
						if (restores) activeLanguageButton.current?.focus();
					}}
				>
					<LanguagePicker
						languages={settings.languages}
						current={draft.source.language ?? ""}
						onPick={(language) => {
							host.setAttrs({ language });
							setOpened(null);
							activeLanguageButton.current?.focus();
						}}
					/>
				</ToolPanel>
			) : null}
			{mode === null && opened === "lines" && picked ? (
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
						onLink={
							links.askProse &&
							(() => {
								setOpened(null);
								links.askProse?.(picked);
								focusBody();
							})
						}
					/>
				</ToolPanel>
			) : null}
		</>
	);
}
