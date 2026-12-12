import { createContext, type ReactNode, useContext } from "react";

/** 부품 안의 말(닫기, 지우기 등). 앱이 자기 언어로 덮어쓴다. */
export interface UiLabels {
	loading: string;
	clear: string;
	remove: string;
	close: string;
	show: string;
	hide: string;
	more: string;
	clearFilter: string;
	selectAll: string;
	clearSelection: string;
	previous: string;
	next: string;
	pages: string;
	cancel: string;
	collapse: string;
	expand: string;
	themeSystem: string;
	themeLight: string;
	themeDark: string;
	theme: string;
	resize: string;
}

const KO: UiLabels = {
	loading: "불러오는 중",
	clear: "지우기",
	remove: "빼기",
	close: "닫기",
	show: "보기",
	hide: "가리기",
	more: "더 보기",
	clearFilter: "필터 지우기",
	selectAll: "모두 고르기",
	clearSelection: "고른 것 풀기",
	previous: "이전",
	next: "다음",
	pages: "쪽",
	cancel: "취소",
	collapse: "사이드바 접기",
	expand: "사이드바 펼치기",
	themeSystem: "시스템",
	themeLight: "밝게",
	themeDark: "어둡게",
	theme: "화면 모드",
	resize: "너비 조절",
};

const LabelsContext = createContext<UiLabels>(KO);

export function UiLabelsProvider({ labels, children }: { labels: Partial<UiLabels>; children: ReactNode }) {
	return <LabelsContext value={{ ...KO, ...labels }}>{children}</LabelsContext>;
}

export const useUiLabels = (): UiLabels => useContext(LabelsContext);
