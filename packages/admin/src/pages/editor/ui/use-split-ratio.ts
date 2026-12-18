import { useState } from "react";
import { SETTINGS_PREFIX } from "../../../shared/settings/keys.ts";
import { parseSplitRatio } from "../model/translation-model.ts";

const KEY = `${SETTINGS_PREFIX}sourceSplit`;

function storedRatio(): number {
	try {
		return parseSplitRatio(localStorage.getItem(KEY));
	} catch {
		return parseSplitRatio(null);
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
