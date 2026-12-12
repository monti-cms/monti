import type { ErrorCode } from "@monti-cms/core";
import type { UiLabels } from "@monti-cms/shared-ui";
import { koScreens, type ScreenMessages } from "./screens.ts";

/** 관리자 화면의 말 한 벌. 한국어가 기준이고 영어(`en.ts`)는 같은 모양이다. */
export interface Messages {
	ui: Partial<UiLabels>;
	nav: {
		menu: string;
		content: string;
		manage: string;
		media: string;
		trash: string;
		tools: string;
		settings: string;
		resize: string;
	};
	pages: { media: string; trash: string; settings: string; keys: string; entry: string };
	placeholder: string;
	/** 화면들의 말. */
	screens: ScreenMessages;
	signIn: {
		email: string;
		password: string;
		show: string;
		hide: string;
		submit: string;
		pending: string;
		credentials: string;
		locked: string;
		other: string;
	};
	/** core의 실패 코드(`MontiError.code`)를 화면의 말로. 코드가 없는 실패(연결 끊김)는 `unknown`. */
	errors: Record<ErrorCode | "unknown", string>;
}

export const ko: Messages = {
	ui: {
		loading: "불러오는 중",
		clear: "지우기",
		remove: "빼기",
		close: "닫기",
		show: "보기",
		hide: "가리기",
		more: "더 보기",
		clearFilter: "필터 지우기",
		selectAll: "이 쪽 모두 고르기",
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
	},
	nav: {
		menu: "관리자 메뉴",
		content: "콘텐츠",
		manage: "관리",
		media: "미디어",
		trash: "휴지통",
		tools: "도구",
		settings: "설정",
		resize: "사이드바 너비 조절",
	},
	pages: { media: "미디어", trash: "휴지통", settings: "설정", keys: "API 키", entry: "글" },
	placeholder: "이 화면은 아직 그리지 않았습니다.",
	screens: koScreens,
	signIn: {
		email: "이메일",
		password: "비밀번호",
		show: "비밀번호 보기",
		hide: "비밀번호 가리기",
		submit: "로그인",
		pending: "로그인 중…",
		credentials: "이메일 또는 비밀번호가 맞지 않습니다.",
		locked: "1분 뒤에 다시 시도해 주세요.",
		other: "로그인하지 못했습니다. 다시 시도해 주세요.",
	},
	errors: {
		BAD_REQUEST: "보낸 값이 맞지 않습니다.",
		UNAUTHORIZED: "로그인이 필요합니다.",
		FORBIDDEN: "이 일을 할 권한이 없습니다.",
		NOT_FOUND: "찾을 수 없습니다.",
		CONFLICT: "그사이 다른 곳에서 먼저 저장했습니다.",
		unknown: "서버에 닿지 못했습니다. 다시 시도해 주세요.",
	},
};
