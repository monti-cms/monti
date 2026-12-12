import type { ErrorCode } from "@monti-cms/core";
import type { UiLabels } from "@monti-cms/shared-ui";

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
	/** 글 목록(#/c/:collection). 개수와 이름이 드는 말은 함수다. */
	list: {
		/** 표의 이름. */
		table: string;
		count: (shown: number, total?: number) => string;
		range: (from: number, to: number, total: number) => string;
		perPage: (size: number) => string;
		search: string;
		searchLabel: string;
		searchClear: string;
		picker: string;
		targets: { all: string; title: string; slug: string; body: string };
		scopeAll: string;
		newEntry: string;
		more: string;
		fromTemplate: string;
		columns: {
			status: string;
			title: string;
			locale: string;
			updated_at: string;
			published_at: string;
			created_at: string;
		};
		status: { draft: string; published: string; changed: string };
		statusFilter: { all: string; changed: string };
		allLocales: string;
		none: string;
		anyValue: string;
		sortText: { asc: string; desc: string };
		sortDate: { desc: string; asc: string };
		dates: { all: string; today: string; "7d": string; "30d": string };
		clearFilter: string;
		clearFilterOf: (column: string) => string;
		hideColumn: string;
		addColumn: string;
		resizeColumn: (column: string) => string;
		untitled: string;
		select: (title: string) => string;
		selectPage: string;
		selected: (count: number) => string;
		clearSelection: string;
		rowMore: string;
		open: string;
		openNewTab: string;
		moveTo: string;
		top: string;
		publish: string;
		unpublish: string;
		toTrash: string;
		up: string;
		path: string;
		filters: (count: number) => string;
		clearAll: string;
		noMatch: string;
		clearSearch: string;
		clearFilters: string;
		empty: string;
		firstEntry: string;
		trashAsk: string;
		trashAskFolder: (name: string) => string;
		trashAskWhy: (published: number) => string;
		trashed: string;
		undo: string;
		published: (count: number) => string;
		unpublished: (count: number) => string;
		moved: (count: number, folder: string) => string;
		changedName: string;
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
	list: {
		table: "글 목록",
		count: (shown, total) =>
			total === undefined
				? `${shown.toLocaleString("ko")}`
				: `${shown.toLocaleString("ko")} / ${total.toLocaleString("ko")}편`,
		range: (from, to, total) =>
			`${from.toLocaleString("ko")}–${to.toLocaleString("ko")} / ${total.toLocaleString("ko")}편`,
		perPage: (size) => `${size}개씩`,
		search: "검색",
		searchLabel: "글 찾기",
		searchClear: "검색어 지우기",
		picker: "찾을 곳",
		targets: { all: "전체", title: "제목", slug: "주소", body: "본문" },
		scopeAll: "모든 폴더",
		newEntry: "새 글",
		more: "더 만들기",
		fromTemplate: "템플릿으로 쓰기",
		columns: {
			status: "상태",
			title: "제목",
			locale: "언어",
			updated_at: "수정한 날",
			published_at: "발행한 날",
			created_at: "만든 날",
		},
		status: { draft: "초안", published: "발행됨", changed: "바뀜" },
		statusFilter: { all: "모두", changed: "바뀜 있음" },
		allLocales: "모든 언어",
		none: "—",
		anyValue: "모두",
		sortText: { asc: "오름차순", desc: "내림차순" },
		sortDate: { desc: "최근부터", asc: "오래전부터" },
		dates: { all: "모든 날짜", today: "오늘", "7d": "최근 7일", "30d": "최근 30일" },
		clearFilter: "필터 지우기",
		clearFilterOf: (column) => `${column} 필터 지우기`,
		hideColumn: "열 숨기기",
		addColumn: "열 추가",
		resizeColumn: (column) => `${column} 열 너비 조절`,
		untitled: "제목 없음",
		select: (title) => `${title} 고르기`,
		selectPage: "이 쪽 모두 고르기",
		selected: (count) => `${count.toLocaleString("ko")}개 선택`,
		clearSelection: "고르기 풀기",
		rowMore: "더 보기",
		open: "열기",
		openNewTab: "새 탭에서 열기",
		moveTo: "폴더로 옮기기",
		top: "맨 위",
		publish: "발행",
		unpublish: "발행 취소",
		toTrash: "휴지통으로",
		up: "상위 폴더로",
		path: "폴더 경로",
		filters: (count) => `필터 ${count}개`,
		clearAll: "모두 지우기",
		noMatch: "맞는 글이 없습니다.",
		clearSearch: "검색어 지우기",
		clearFilters: "필터 해제",
		empty: "아직 글이 없습니다.",
		firstEntry: "첫 글 쓰기",
		trashAsk: "휴지통으로 옮길까요?",
		trashAskFolder: (name) => `${name}을(를) 휴지통으로 옮길까요?`,
		trashAskWhy: (published) => `발행된 글 ${published}편이 사이트에서 내려갑니다.`,
		trashed: "휴지통으로 옮겼습니다",
		undo: "되돌리기",
		published: (count) => `${count}편을 발행했습니다`,
		unpublished: (count) => `${count}편의 발행을 취소했습니다`,
		moved: (count, folder) => `${count}편을 ${folder}(으)로 옮겼습니다`,
		changedName: "바뀜",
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
