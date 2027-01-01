import { useEffect, useState } from "react";
import type { InboxStatus } from "../../types.ts";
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

/** 상단 헤더 검색어 · 다중 태그 · 상태로 만든 목록 조건. */
export function useFilters() {
	const [text, setText] = useState("");
	const [settled, setSettled] = useState("");
	const [tags, setTags] = useState<readonly string[]>([]);
	const [status, setStatus] = useState<InboxStatus>("inbox");
	const typed = text.trim();
	useEffect(() => {
		const timer = setTimeout(setSettled, SEARCH_DELAY, typed);
		return () => clearTimeout(timer);
	}, [typed]);
	// 비운 칸은 기다리지 않고 바로 푼다.
	const search = typed === "" ? "" : settled;
	const toggleTag = (tag: string) =>
		setTags((was) => (was.includes(tag) ? was.filter((each) => each !== tag) : [...was, tag]));
	const clearTags = () => setTags([]);
	return {
		text,
		setText,
		tags,
		filters: { status, search, ...(tags.length > 0 && { tags }) },
		filtered: search !== "" || tags.length > 0,
		toggleTag,
		clearTags,
		setStatus: (next: InboxStatus) => {
			setStatus(next);
			setTags([]);
		},
		clear: () => {
			setText("");
			setTags([]);
		},
	};
}
