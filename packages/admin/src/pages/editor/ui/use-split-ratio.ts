import { useState } from "react";
import { SETTINGS_PREFIX } from "../../../shared/settings/keys.ts";
import { parseSourceAligned } from "../model/row-align.ts";
import { parseSplitRatio } from "../model/translation-model.ts";

const KEY = `${SETTINGS_PREFIX}sourceSplit`;
const ALIGN_KEY = `${SETTINGS_PREFIX}sourceAligned`;

function storedRatio(): number {
	try {
		return parseSplitRatio(localStorage.getItem(KEY));
	} catch {
		return parseSplitRatio(null);
	}
}

function storedAligned(): boolean {
	try {
		return parseSourceAligned(localStorage.getItem(ALIGN_KEY));
	} catch {
		return true;
	}
}

/** 원문 칸의 몫. 끌어 놓거나 글쇠로 바꾼 값을 이 브라우저에 적어 다음에 연 글에서도 쓴다. */
export function useSplitRatio() {
	const [ratio, setRatio] = useState(storedRatio);
	const change = (next: number, done: boolean) => {
		setRatio(next);
		if (!done) return;
		try {
			localStorage.setItem(KEY, String(next));
		} catch {
			// 저장소를 못 쓰면 이번 화면에서만 기억한다.
		}
	};
	return [ratio, change] as const;
}

/** 원문-번역 행 맞춤 여부. 기본은 켜짐이고 브라우저에 기억한다. */
export function useSourceAligned() {
	const [aligned, setAligned] = useState(storedAligned);
	const change = (next: boolean) => {
		setAligned(next);
		try {
			localStorage.setItem(ALIGN_KEY, String(next));
		} catch {
			// 저장소를 못 쓰면 이번 화면에서만 기억한다.
		}
	};
	return [aligned, change] as const;
}
