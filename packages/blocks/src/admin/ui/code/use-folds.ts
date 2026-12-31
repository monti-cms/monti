"use client";

import { useState } from "react";
import type { LineEffect } from "../../../code/types";
import type { CodeLines } from "../../model/code-lines";

interface FoldState {
	starts: readonly number[];
	open: ReadonlySet<number>;
}

/** 바뀐 접기들에 열고 닫은 것을 잇는다. 글을 고쳐 자리만 밀렸으면 차례대로 잇고, 새로 생긴 접기는 펼쳐 둔다. */
function carry({ starts, open }: FoldState, next: readonly number[]): FoldState {
	const isOpen = (start: number, index: number) =>
		starts.length === next.length ? open.has(starts[index] ?? -1) : open.has(start) || !starts.includes(start);
	return { starts: next, open: new Set(next.filter(isOpen)) };
}

const isInside = ({ start, end }: LineEffect, lines: CodeLines) => start + 1 < lines.end && lines.start < end;

/** 접기를 열고 닫는 화면 상태. 문서는 바꾸지 않는다. 커서(`caret`)가 닫힌 줄로 들어가면 펼친다. */
export function useFolds(folds: readonly LineEffect[], caret: CodeLines | null) {
	const starts = folds.map(({ start }) => start);
	const [state, setState] = useState<FoldState>(() => ({
		starts,
		open: new Set(folds.flatMap(({ start, attrs }) => (attrs?.open ? [start] : []))),
	}));
	const [before, setBefore] = useState(caret);
	let shown = state.starts.join() === starts.join() ? state : carry(state, starts);
	const hasMoved = before?.start !== caret?.start || before?.end !== caret?.end;
	if (hasMoved) setBefore(caret);
	if (hasMoved && caret) {
		const entered = folds.filter((fold) => isInside(fold, caret)).map(({ start }) => start);
		if (entered.some((start) => !shown.open.has(start)))
			shown = { ...shown, open: new Set([...shown.open, ...entered]) };
	}
	if (shown !== state) setState(shown);
	const closed = folds.filter(({ start, end }) => end - start > 1 && !shown.open.has(start));
	return {
		closed,
		isOpen: (start: number) => shown.open.has(start),
		isHidden: (line: number) => closed.some(({ start, end }) => start < line && line < end),
		/** `lines`를 가린 접기를 모두 펼친다. */
		reveal: (lines: CodeLines) => {
			const covering = folds.filter((fold) => isInside(fold, lines)).map(({ start }) => start);
			setState({ ...shown, open: new Set([...shown.open, ...covering]) });
		},
		toggle: (start: number) => {
			const open = new Set(shown.open);
			if (!open.delete(start)) open.add(start);
			setState({ ...shown, open });
		},
	};
}

export type Folds = ReturnType<typeof useFolds>;
