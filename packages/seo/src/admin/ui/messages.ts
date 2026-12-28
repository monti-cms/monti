import type { AdminPluginApi } from "@monti-cms/admin";

// 미리보기 팝업의 말. `확인할 일` 진단의 말은 `model/diagnose.ts`에 있다.

const ko = {
	search: "검색 결과",
	share: "공유 카드",
	noindex: "검색에서 제외",
	noTitle: "제목 없음",
	noDescription: "설명 없음",
};

const en: typeof ko = {
	search: "Search result",
	share: "Share card",
	noindex: "Hidden from search",
	noTitle: "No title",
	noDescription: "No description",
};

export const MESSAGES: Record<AdminPluginApi["language"], typeof ko> = { ko, en };
