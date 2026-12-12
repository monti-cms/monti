import type { ErrorCode } from "@monti-cms/core";

/** 관리자 화면의 말 한 벌. 한국어가 기준이고 영어(`en.ts`)는 같은 모양이다. */
export interface Messages {
	nav: {
		menu: string;
		content: string;
		manage: string;
		media: string;
		trash: string;
		keys: string;
		settings: string;
	};
	theme: { label: string; system: string; light: string; dark: string };
	pages: { media: string; trash: string; settings: string; keys: string; entry: string };
	placeholder: string;
	signIn: {
		email: string;
		password: string;
		submit: string;
		credentials: string;
		locked: string;
		other: string;
	};
	list: {
		/** 머리의 글 수(`26편`). */
		count: (count: number) => string;
		search: string;
		create: string;
		createMenu: string;
		/** 템플릿 메뉴 항목(`공지 틀로 시작하기`). */
		fromTemplate: (name: string) => string;
		filter: string;
		all: string;
		published: string;
		changed: string;
		draft: string;
		path: string;
		columns: {
			title: string;
			tags: string;
			author: string;
			name: string;
			role: string;
			locales: string;
			updated: string;
		};
		untitled: string;
		noSlug: string;
		selectAll: string;
		select: (title: string) => string;
		more: string;
		toTrash: string;
		bulk: { move: string; publish: string; unpublish: string; toTrash: string; clear: string };
		empty: { title: string; description: string };
		noMatch: { title: string; description: string; clear: string };
		/** 바닥의 범위(`1–25 / 26편`). */
		range: (from: number, to: number, total: number) => string;
		pageSize: string;
		perPage: (size: number) => string;
		previous: string;
		next: string;
	};
	editor: {
		back: string;
		saved: string;
		preview: string;
		edit: string;
		settings: string;
		publish: string;
		publishMenu: string;
		revert: string;
		compare: string;
		locales: string;
		addLocale: string;
		title: string;
		titlePlaceholder: string;
		body: string;
		suggestionLabel: string;
		applied: string;
		published: string;
		reverted: string;
		panel: {
			slug: string;
			cover: string;
			change: string;
			remove: string;
			noCover: string;
			summary: string;
			folder: string;
			noFolder: string;
			author: string;
			tags: string;
			removeTag: (name: string) => string;
			seo: string;
			seoTitle: string;
			seoDescription: string;
			hidden: string;
			close: string;
		};
		conflict: {
			title: string;
			note: string;
			mine: string;
			latest: string;
			keepMine: string;
			takeLatest: string;
			close: string;
		};
	};
	ai: {
		title: string;
		open: string;
		/** 알약에 얹는 말풍선(`Monti AI · ⌘J`). */
		tooltip: string;
		newChat: string;
		close: string;
		input: string;
		placeholder: string;
		send: string;
		stop: string;
		thinking: string;
		emptyTitle: string;
		emptyDescription: string;
		suggestions: readonly string[];
	};
	/** core의 실패 코드(`MontiError.code`)를 화면의 말로. 코드가 없는 실패(연결 끊김)는 `unknown`. */
	errors: Record<ErrorCode | "unknown", string>;
}

export const ko: Messages = {
	nav: {
		menu: "관리자 메뉴",
		content: "콘텐츠",
		manage: "관리",
		media: "미디어",
		trash: "휴지통",
		keys: "API 키",
		settings: "설정",
	},
	theme: { label: "화면 모드", system: "시스템", light: "밝게", dark: "어둡게" },
	pages: { media: "미디어", trash: "휴지통", settings: "설정", keys: "API 키", entry: "글" },
	placeholder: "이 화면은 아직 그리지 않았습니다.",
	signIn: {
		email: "이메일",
		password: "비밀번호",
		submit: "로그인",
		credentials: "이메일 또는 비밀번호가 맞지 않습니다.",
		locked: "1분 뒤에 다시 시도해 주세요.",
		other: "로그인하지 못했습니다. 다시 시도해 주세요.",
	},
	list: {
		count: (count) => `${count.toLocaleString("ko")}편`,
		search: "제목 · 주소로 찾기",
		create: "새 글",
		createMenu: "더 많은 만들기 방법",
		fromTemplate: (name) => `${name}로 시작하기`,
		filter: "발행 상태",
		all: "전체",
		published: "발행됨",
		changed: "바뀜",
		draft: "초안",
		path: "폴더 경로",
		columns: {
			title: "제목",
			tags: "태그",
			author: "글쓴이",
			name: "이름",
			role: "역할",
			locales: "언어",
			updated: "수정한 날",
		},
		untitled: "제목 없음",
		noSlug: "주소 없음",
		selectAll: "이 쪽 모두 고르기",
		select: (title) => `${title} 고르기`,
		more: "더보기",
		toTrash: "휴지통으로",
		bulk: { move: "폴더로 옮기기", publish: "발행", unpublish: "발행 취소", toTrash: "휴지통으로", clear: "선택 해제" },
		empty: { title: "아직 글이 없습니다", description: "첫 글을 쓰면 여기에 모입니다." },
		noMatch: { title: "맞는 글이 없습니다", description: "찾는 말이나 상태를 바꿔 보세요.", clear: "필터 지우기" },
		range: (from, to, total) => `${from}–${to} / ${total.toLocaleString("ko")}편`,
		pageSize: "한 쪽에 보일 수",
		perPage: (size) => `${size}개씩`,
		previous: "이전 쪽",
		next: "다음 쪽",
	},
	editor: {
		back: "목록으로",
		saved: "저장됨",
		preview: "미리보기",
		edit: "편집",
		settings: "글 설정",
		publish: "발행하기",
		publishMenu: "발행 방법 더 보기",
		revert: "초안 되돌리기",
		compare: "충돌 비교 보기",
		locales: "언어",
		addLocale: "언어",
		title: "제목",
		titlePlaceholder: "제목 없음",
		body: "본문",
		suggestionLabel: "본문 문단",
		applied: "AI 제안을 적용했어요",
		published: "발행했어요",
		reverted: "발행본으로 되돌렸어요",
		panel: {
			slug: "주소",
			cover: "표지",
			change: "바꾸기",
			remove: "빼기",
			noCover: "표지 없음",
			summary: "요약",
			folder: "폴더",
			noFolder: "폴더 밖",
			author: "글쓴이",
			tags: "태그",
			removeTag: (name) => `${name} 빼기`,
			seo: "검색 노출",
			seoTitle: "SEO 제목",
			seoDescription: "SEO 설명",
			hidden: "목록에 숨기기",
			close: "글 설정 닫기",
		},
		conflict: {
			title: "동시 수정 충돌",
			note: "그사이 다른 곳에서 먼저 저장했습니다.",
			mine: "내 작업본",
			latest: "최신본",
			keepMine: "내 것으로 저장",
			takeLatest: "최신본 불러오기",
			close: "비교 닫기",
		},
	},
	ai: {
		title: "Monti AI",
		open: "Monti AI 열기",
		tooltip: "Monti AI · ⌘J",
		newChat: "새 대화",
		close: "닫기",
		input: "메시지",
		placeholder: "Monti에게 묻기",
		send: "보내기",
		stop: "멈추기",
		thinking: "생각하는 중",
		emptyTitle: "무엇을 도와드릴까요?",
		emptyDescription: "글을 고치거나, 찾거나, 옮기는 일을 맡겨 보세요.",
		suggestions: ["요약 두 문장으로 줄이기", "초안 글 모아 보기", "태그 정리하기"],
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
