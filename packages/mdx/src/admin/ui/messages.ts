import type { AdminPluginApi } from "@monti-cms/admin";

// MDX 보기 화면의 말. `확인할 일` 진단의 말은 `model/diagnose.ts`에 있다.

const ko = {
	untitled: "제목 없음",
	back: "초안으로 돌아가기",
	copy: "복사",
	copied: "복사했어요",
	copyError: "복사하지 못했어요",
	empty: "아직 내용이 없어요",
	writeError: "MDX로 바꾸지 못했어요",
};

const en: typeof ko = {
	untitled: "Untitled",
	back: "Back to draft",
	copy: "Copy",
	copied: "Copied",
	copyError: "Couldn't copy",
	empty: "Nothing here yet",
	writeError: "Couldn't convert to MDX",
};

export const MESSAGES: Record<AdminPluginApi["language"], typeof ko> = { ko, en };
