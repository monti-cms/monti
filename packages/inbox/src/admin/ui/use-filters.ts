import { useEffect, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { parseOmniInput } from "../model/capture.ts";
import { type InboxViewMode, parseInboxViewMode } from "../model/view-mode.ts";

const VIEW_KEY = "monti.inbox.view";

/** 저장소를 쓸 수 없는 브라우저에서는 기억만 하지 않는다. */
function readView(): InboxViewMode {
	try {
		return parseInboxViewMode(localStorage.getItem(VIEW_KEY));
	} catch {
		return parseInboxViewMode(null);
	}
}

/** 목록 · 메이슨리 가운데 마지막에 고른 보기. */
export function useViewMode() {
	const [view, setView] = useState(readView);
	const change = (next: InboxViewMode) => {
		setView(next);
		try {
			localStorage.setItem(VIEW_KEY, next);
		} catch {}
	};
	return [view, change] as const;
}

/** 적기를 잠깐 멈추면 찾는다. */
const SEARCH_DELAY = 250;

/** 상단 입력창의 글과, 그 글 · 태그 · 상태로 만든 목록 조건. */
export function useFilters() {
	const [text, setText] = useState("");
	const [settled, setSettled] = useState("");
	const [tag, setTag] = useState<string>();
	const [status, setStatus] = useState<InboxStatus>("inbox");
	const input = parseOmniInput(text);
	// 주소를 붙여넣은 것은 찾으려는 말이 아니다.
	const typed = input.kind === "memo" ? input.text : "";
	useEffect(() => {
		const timer = setTimeout(setSettled, SEARCH_DELAY, typed);
		return () => clearTimeout(timer);
	}, [typed]);
	// 비운 칸은 기다리지 않고 바로 푼다.
	const search = typed === "" ? "" : settled;
	return {
		text,
		setText,
		filters: { status, search, ...(tag !== undefined && { tag }) },
		filtered: search !== "" || tag !== undefined,
		setTag,
		setStatus: (next: InboxStatus) => {
			setStatus(next);
			setTag(undefined);
		},
		clear: () => {
			setText("");
			setTag(undefined);
		},
	};
}
