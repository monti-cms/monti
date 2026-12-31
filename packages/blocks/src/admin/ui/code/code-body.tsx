"use client";

import {
	Button,
	CodeAside,
	CodeBlockActions,
	CodeBlockCopyButton,
	CodeBlockLanguage,
	CodeBlockTitle,
	CodeEditorArea,
	CodeGround,
	CodeNumber,
	type CodeNumberProps,
	Icon,
} from "@monti-cms/ui";
import { FileCode2 } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { languageName } from "../../../code/highlight";
import type { LineEffect, ResolvedCodeBlock } from "../../../code/types";
import { ANCHOR } from "../../../code/values";
import { type CodeLines, foldsIn } from "../../model/code-lines";
import { groundOf, lookOf } from "../../model/code-look";
import { isComposing } from "../inline-text";
import type { Folds } from "./use-folds";

/** 언어를 정하지 않은 코드. */
export const PLAIN_TEXT = "일반 텍스트";

export interface CodeHeadProps {
	source: ResolvedCodeBlock;
	/** 탐색기 안에서는 탐색기가 파일 경로를 보인다. */
	parentType: string | null;
	/** 읽기만 할 때 머리 줄에 서는 복사 버튼. */
	copies: boolean;
	/** 초안에서 머리 줄의 파일 이름을 눌러 바로 고친다. */
	onTitleCommit?: (title: string | undefined) => boolean;
	/** 초안에서 머리 줄의 언어 이름을 눌러 언어 선택기를 연다. */
	languageButton?: RefObject<HTMLButtonElement | null>;
	languageOpen?: boolean;
	onLanguageClick?: () => void;
}

/** 머리 줄 안에서 파일 이름을 눌러 바로 고치는 입력. Enter나 떠날 때 적고, Escape는 취소한다. */
function HeadTitle({ value, onCommit }: { value: string; onCommit: (title: string | undefined) => boolean }) {
	const [editing, setEditing] = useState(false);
	const [text, setText] = useState(value);
	const input = useRef<HTMLInputElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const done = useRef(false);
	const restoreFocus = useRef(false);
	useEffect(() => {
		if (editing) {
			input.current?.focus();
			input.current?.select();
		} else if (restoreFocus.current) {
			restoreFocus.current = false;
			button.current?.focus();
		}
	}, [editing]);
	const finish = (save: boolean, focusBack = false) => {
		if (done.current) return;
		done.current = true;
		restoreFocus.current = focusBack;
		if (save) {
			const trimmed = text.trim();
			if (trimmed !== value) onCommit(trimmed || undefined);
		}
		setEditing(false);
	};
	if (editing) {
		return (
			<input
				ref={input}
				className="monti-block-code-title-input"
				aria-label="파일 이름 수정"
				value={text}
				onChange={(event) => setText(event.target.value)}
				onBlur={() => finish(true)}
				onKeyDown={(event) => {
					if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s" && text.trim() !== value)
						onCommit(text.trim() || undefined);
					if (isComposing(event)) return;
					if (event.key === "Escape") {
						event.preventDefault();
						finish(false, true);
					} else if (event.key === "Enter") {
						event.preventDefault();
						finish(true, true);
					}
				}}
			/>
		);
	}
	return (
		<button
			ref={button}
			type="button"
			className="monti-block-code-title-btn"
			title="파일 이름 수정"
			onClick={() => {
				done.current = false;
				setText(value);
				setEditing(true);
			}}
		>
			{value}
		</button>
	);
}

/** 머리 줄: 파일 이름이 있으면 왼쪽에 아이콘+파일명, 오른쪽에 언어를 두고, 파일 이름이 없으면 왼쪽에 언어를 둔다. */
export function CodeHead({
	source,
	parentType,
	copies,
	onTitleCommit,
	languageButton,
	languageOpen = false,
	onLanguageClick,
}: CodeHeadProps) {
	const { code, language, title } = source;
	const langLabel = language ? languageName(language) : PLAIN_TEXT;
	const showTitle = Boolean(title) && parentType !== "codeExplorer";
	const langNode = onLanguageClick ? (
		<Button
			ref={languageButton}
			variant="quiet"
			size="xs"
			aria-haspopup="dialog"
			aria-expanded={languageOpen}
			onClick={onLanguageClick}
		>
			{langLabel}
		</Button>
	) : (
		<CodeBlockLanguage readOnly value={langLabel} />
	);
	if (showTitle && title) {
		return (
			<>
				<CodeBlockTitle>
					<Icon icon={FileCode2} size="sm" />
					{onTitleCommit ? <HeadTitle value={title} onCommit={onTitleCommit} /> : title}
				</CodeBlockTitle>
				<CodeBlockActions>
					{langNode}
					{copies ? <CodeBlockCopyButton value={code} /> : null}
				</CodeBlockActions>
			</>
		);
	}
	return (
		<>
			{langNode}
			{copies ? (
				<CodeBlockActions>
					<CodeBlockCopyButton value={code} />
				</CodeBlockActions>
			) : null}
		</>
	);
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
	/** 본문의 글과 이을 줄을 고르기를 기다리는 중. */
	pickable?: boolean;
	/** 옮겨 와서 잠깐 강조하는 줄들. */
	flash?: CodeLines | null;
	/** 줄 번호 한 칸에 거는 것들. */
	numberProps?: (line: number) => Pick<CodeNumberProps, "onPointerDown" | "onMouseDown" | "onContextMenu" | "onClick">;
	children: ReactNode;
}

/** 줄 번호 · 줄마다의 바탕 · 접힌 줄의 요약과 코드. 줄은 화면의 줄이다. */
export function CodeBody(props: CodeBodyProps) {
	const { lineCount, effects, folds, numbers, readOnly, picked = null, picking, pickable, flash = null } = props;
	const { numberProps, children } = props;
	const all = foldsIn(effects).filter(({ start, end }) => end - start > 1);
	const rows = Array.from({ length: lineCount }, (_, line) => line).filter((line) => !folds.isHidden(line));
	const ground = (line: number) => groundOf(effects, picked ?? flash, line);
	const isLinked = (line: number) =>
		effects.some(({ name, start, end }) => name === ANCHOR && start <= line && line < end);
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
						picked={ground(line) === "picked"}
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
						linked={isLinked(line)}
						pickable={pickable}
						data-reveal={flash?.start === line ? "" : undefined}
						{...numberProps?.(line)}
					/>
				);
			})}
			grounds={rows.map((line) => <CodeGround key={line} tone={ground(line)} />)}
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
