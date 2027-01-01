import { useEffect, useRef, useState } from "react";
import { copyTextOf } from "../model/insert.ts";
import { type InboxListItem, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";

/** 짧은 피드백 상태(복사했어요 · 본문에 넣었어요). */
export function useFlashFlag(ms = 1400) {
	const [active, setActive] = useState(false);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	return {
		active,
		flash: () => {
			setActive(true);
			clearTimeout(timer.current);
			timer.current = setTimeout(() => setActive(false), ms);
		},
	};
}

/** 조각의 글을 클립보드에 담는다. 실제로 담은 경우에만 `copied`가 잠깐 켜진다. */
export function useCopyItem({ id }: InboxListItem) {
	const { api } = useInboxUi();
	const { active, flash } = useFlashFlag();
	const copy = async () => {
		try {
			const text = copyTextOf(await inboxOf(api).get({ id }));
			if (!text) return;
			await navigator.clipboard.writeText(text);
			flash();
		} catch {
			// 담지 못하면 `복사했어요`가 뜨지 않는다.
		}
	};
	return { copied: active, copy: () => void copy() };
}
