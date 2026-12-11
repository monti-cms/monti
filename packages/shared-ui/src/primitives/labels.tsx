import { createContext, type ReactNode, useContext, useMemo } from "react";

/**
 * 부품이 스스로 쓰는 말: 화면 읽기 이름과 기본 버튼 이름뿐이다. 기본은 영어이고, 앱은 자기 말 사전에서
 * `UiLabelsProvider`로 넘긴다. 부품마다 같은 말을 prop으로 받을 수도 있고, 그쪽이 이긴다.
 */
export interface UiLabels {
	/** 일하는 중인 컨트롤의 이름(글자 버튼에 말이 없을 때). */
	loading: string;
	/** 칸의 글자를 지우는 ×. */
	clear: string;
	/** 칩을 빼는 ×. */
	remove: string;
	/** 토스트를 닫는 ×. */
	close: string;
	/** 비밀 값 보기. */
	show: string;
	/** 비밀 값 가리기. */
	hide: string;
	/** 행이나 머리의 ⋯(나머지 동작). */
	more: string;
	/** 켜진 필터 칩의 ×. */
	clearFilter: string;
	/** 표 머리의 전체 고르기. */
	selectAll: string;
	/** 고른 것을 모두 푸는 글자 버튼. */
	clearSelection: string;
	/** 페이지 나누기의 앞쪽 끝. */
	previous: string;
	/** 페이지 나누기의 뒤쪽 끝. */
	next: string;
	/** 페이지 나누기 전체의 이름. */
	pages: string;
	/** 대화상자와 시트의 "취소". */
	cancel: string;
	/** 사이드바를 레일로 접기. */
	collapse: string;
	/** 레일을 사이드바로 펼치기. */
	expand: string;
	/** 화면 모드: 시스템을 따름, 밝게, 어둡게. */
	themeSystem: string;
	themeLight: string;
	themeDark: string;
	/** 화면 모드 고르기 전체의 이름. */
	theme: string;
	/** 너비 손잡이의 기본 이름. */
	resize: string;
}

export const DEFAULT_UI_LABELS: UiLabels = {
	loading: "Loading",
	clear: "Clear",
	remove: "Remove",
	close: "Close",
	show: "Show",
	hide: "Hide",
	more: "More",
	clearFilter: "Clear filter",
	selectAll: "Select all on this page",
	clearSelection: "Clear selection",
	previous: "Previous",
	next: "Next",
	pages: "Pages",
	cancel: "Cancel",
	collapse: "Collapse sidebar",
	expand: "Expand sidebar",
	themeSystem: "System",
	themeLight: "Light",
	themeDark: "Dark",
	theme: "Theme",
	resize: "Resize",
};

const UiLabelsContext = createContext<UiLabels>(DEFAULT_UI_LABELS);

/** 앱의 말을 부품에 넘긴다. 일부만 줘도 되고, 나머지는 바깥 provider나 영어 기본값이다. */
export function UiLabelsProvider({ labels, children }: { labels: Partial<UiLabels>; children: ReactNode }) {
	const outer = useContext(UiLabelsContext);
	const value = useMemo(() => ({ ...outer, ...labels }), [outer, labels]);
	return <UiLabelsContext value={value}>{children}</UiLabelsContext>;
}

export function useUiLabels(): UiLabels {
	return useContext(UiLabelsContext);
}
