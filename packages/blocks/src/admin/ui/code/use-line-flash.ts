"use client";

import { type RefObject, useEffect, useState } from "react";
import { type CodeDraft, screenLines } from "../../model/code-draft";
import type { CodeLines } from "../../model/code-lines";
import { useRevealed } from "../use-revealed";
import type { Folds } from "./use-folds";

/** 옮겨 간 줄을 강조해 두는 시간(ms). 블로그의 코드 연결과 같다. */
const FLASH_FOR = 2500;

/** 이벤트에 실려 온 줄들. 코드에 없는 줄이면 `null`이다. */
function linesIn(detail: unknown, count: number): CodeLines | null {
	const { start, end } = (detail ?? {}) as Partial<CodeLines>;
	if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
	const lines = { start: Number(start), end: Number(end) };
	return 0 <= lines.start && lines.start < lines.end && lines.end <= count ? lines : null;
}

/** 이 코드로 옮겨 오면(`monti:reveal`) 그 줄을 가린 접기를 펼치고 잠깐 강조한다. 문서는 바꾸지 않는다. */
export function useLineFlash(frame: RefObject<HTMLElement | null>, draft: CodeDraft, folds: Folds): CodeLines | null {
	const [flash, setFlash] = useState<{ code: string; lines: CodeLines } | null>(null);
	useRevealed(frame, (_target, detail) => {
		const lines = linesIn(detail, draft.source.code.split("\n").length);
		if (!lines) return;
		const shown = screenLines(draft, lines);
		folds.reveal(shown);
		setFlash({ code: draft.code, lines: shown });
	});
	useEffect(() => {
		if (!flash) return;
		const timer = setTimeout(() => setFlash(null), FLASH_FOR);
		return () => clearTimeout(timer);
	}, [flash]);
	// 그사이 코드를 고쳤으면 줄이 어긋난다.
	return flash?.code === draft.code ? flash.lines : null;
}
