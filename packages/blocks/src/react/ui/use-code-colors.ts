"use client";

import { useEffect, useMemo, useState } from "react";
import type { CodeColors, CodeToken } from "../../code/types";

let shared: Promise<CodeColors> | undefined;

async function openShared(): Promise<CodeColors> {
	const { codeHighlighter } = await import("../../code/highlight");
	return codeHighlighter({}, { lazy: true });
}

/** 페이지의 코드 블록이 함께 쓰는 기본 하이라이터. 열지 못하면 다음에 다시 연다. */
function sharedColors(): Promise<CodeColors> {
	shared ??= openShared().catch((error: unknown) => {
		shared = undefined;
		throw error;
	});
	return shared;
}

/**
 * 코드를 색칠한 줄들. 언어를 아직 불러오지 않았으면 불러오는 동안 `undefined`고, 그 사이에 언어가 바뀌거나 화면에서 내려가면 늦게 끝난 것은
 * 버린다. `given`이 없으면 `open`이 여는 하이라이터(적지 않으면 기본 하이라이터)를 쓴다. `open`은 늘 같은 함수여야 한다.
 */
export function useCodeColors(
	code: string,
	language: string | undefined,
	given?: CodeColors,
	open: () => Promise<CodeColors> = sharedColors,
) {
	const [opened, setOpened] = useState<{ colors: CodeColors; language: string } | null>(null);
	const isGiven = given?.has(language) === true;
	const colors = isGiven ? given : opened?.language === language ? opened?.colors : undefined;
	useEffect(() => {
		if (!language || isGiven) return;
		let isCurrent = true;
		const load = async () => {
			const next = given ?? (await open());
			if ((await next.load(language)) && isCurrent) setOpened({ colors: next, language });
		};
		// 하이라이터를 열지 못하면 색 없는 코드로 둔다.
		load().catch(() => {});
		return () => {
			isCurrent = false;
		};
	}, [language, given, isGiven, open]);
	return useMemo<CodeToken[][] | undefined>(() => colors?.lines(code, language), [colors, code, language]);
}
