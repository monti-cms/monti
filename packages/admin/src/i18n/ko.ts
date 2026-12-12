import type { ErrorCode } from "@monti-cms/core";
import { fileSize, shortDate } from "./format.ts";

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
	/** 값을 이 언어의 말로. */
	format: { date: (date: Date) => string; size: (bytes: number) => string };
	cancel: string;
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
	media: {
		count: (count: number) => string;
		search: string;
		layout: string;
		grid: string;
		list: string;
		upload: string;
		folders: string;
		all: string;
		columns: { preview: string; name: string; type: string; size: string; updated: string };
		detail: string;
		closeDetail: string;
		type: string;
		size: string;
		dimensions: string;
		created: string;
		uses: string;
		noUses: string;
		copyUrl: string;
		copied: string;
		remove: string;
		removeTitle: (name: string) => string;
		removeNote: string;
		removed: string;
		uploaded: string;
		empty: { title: string; description: string };
		noMatch: { title: string; description: string };
	};
	settings: {
		tabs: { site: string; languages: string; collections: string; admin: string };
		dirty: (count: number) => string;
		revert: string;
		save: string;
		saved: string;
		site: { name: string; voice: string; localeInUrl: string; translated: string; always: string };
		languages: {
			source: string;
			translations: string;
			add: string;
			remove: (name: string) => string;
			none: string;
		};
		collections: { body: string; key: string; label: string; type: string; required: string; relation: string };
		admin: {
			language: string;
			screenMode: string;
			pageSize: string;
			pet: string;
		};
	};
	keys: {
		count: (count: number) => string;
		create: string;
		columns: { name: string; service: string; key: string; created: string };
		revoke: string;
		revokeTitle: (name: string) => string;
		revokeNote: string;
		revoked: string;
		form: { name: string; service: string; submit: string; required: string };
		reveal: {
			title: string;
			notice: string;
			secret: (name: string) => string;
			copy: string;
			copied: string;
			done: string;
		};
		empty: { title: string; description: string };
	};
	trash: {
		count: (count: number) => string;
		empty: string;
		columns: { name: string; kind: string; trashed: string };
		kinds: { entry: string; folder: string; media: string };
		untitled: string;
		selectAll: string;
		select: (name: string) => string;
		restore: string;
		remove: string;
		removeTitle: (count: number) => string;
		removeNote: string;
		emptyTitle: string;
		emptyNote: (count: number) => string;
		restored: (count: number) => string;
		removed: (count: number) => string;
		emptied: string;
		blank: { title: string; description: string };
	};
	ai: {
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
	format: { date: (date) => shortDate(date, "ko"), size: (bytes) => fileSize(bytes, "ko") },
	cancel: "취소",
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
	media: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		search: "파일 이름으로 찾기",
		layout: "보기",
		grid: "격자",
		list: "목록",
		upload: "파일 올리기",
		folders: "폴더",
		all: "전체",
		columns: { preview: "미리보기", name: "파일 이름", type: "종류", size: "크기", updated: "수정한 날" },
		detail: "파일 상세",
		closeDetail: "파일 상세 닫기",
		type: "종류",
		size: "용량",
		dimensions: "크기",
		created: "올린 날",
		uses: "사용 중인 글",
		noUses: "사용 중인 곳 없음",
		copyUrl: "주소 복사",
		copied: "주소를 복사했어요",
		remove: "삭제",
		removeTitle: (name) => `«${name}» 파일을 삭제할까요?`,
		removeNote: "휴지통으로 옮겨지고, 휴지통에서 복원할 수 있습니다.",
		removed: "파일을 휴지통으로 옮겼어요",
		uploaded: "파일을 올렸어요",
		empty: { title: "아직 파일이 없습니다", description: "파일을 올리면 여기에 모입니다." },
		noMatch: { title: "맞는 파일이 없습니다", description: "찾는 말이나 폴더를 바꿔 보세요." },
	},
	settings: {
		tabs: { site: "사이트", languages: "언어", collections: "컬렉션", admin: "관리자" },
		dirty: (count) => `변경 사항 ${count}`,
		revert: "모두 되돌리기",
		save: "저장하고 적용",
		saved: "설정을 저장했어요",
		site: {
			name: "사이트 이름",
			voice: "말투와 규칙",
			localeInUrl: "주소에 언어 표시",
			translated: "번역만",
			always: "항상",
		},
		languages: {
			source: "기본 언어",
			translations: "번역 언어",
			add: "언어 더하기",
			remove: (name) => `${name} 빼기`,
			none: "번역 언어가 없습니다.",
		},
		collections: {
			body: "본문",
			key: "이름",
			label: "보이는 이름",
			type: "종류",
			required: "필수",
			relation: "연결",
		},
		admin: {
			language: "관리자 표시 언어",
			screenMode: "화면 모드",
			pageSize: "목록 페이지 크기",
			pet: "Monti 펫 표시",
		},
	},
	keys: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		create: "새 키 만들기",
		columns: { name: "이름", service: "서비스", key: "키", created: "만든 날" },
		revoke: "폐기",
		revokeTitle: (name) => `«${name}» 키를 폐기할까요?`,
		revokeNote: "이 키를 쓰던 AI 기능이 멈춥니다.",
		revoked: "키를 폐기했어요",
		form: { name: "이름", service: "서비스", submit: "만들기", required: "채워 주세요." },
		reveal: {
			title: "키를 만들었습니다",
			notice: "이 키는 창을 닫으면 다시 볼 수 없습니다.",
			secret: (name) => `${name} 키`,
			copy: "복사",
			copied: "복사했어요",
			done: "완료",
		},
		empty: { title: "아직 API 키가 없습니다", description: "AI 서비스의 키를 넣으면 여기에 모입니다." },
	},
	trash: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		empty: "휴지통 비우기",
		columns: { name: "이름", kind: "종류", trashed: "지운 날" },
		kinds: { entry: "글", folder: "폴더", media: "파일" },
		untitled: "이름 없음",
		selectAll: "모두 고르기",
		select: (name) => `${name} 고르기`,
		restore: "복원",
		remove: "영구 삭제",
		removeTitle: (count) => `${count}개를 영구 삭제할까요?`,
		removeNote: "영구 삭제하면 복원할 수 없습니다.",
		emptyTitle: "휴지통을 비울까요?",
		emptyNote: (count) => `${count.toLocaleString("ko")}개를 모두 영구 삭제합니다. 복원할 수 없습니다.`,
		restored: (count) => `${count}개를 복원했어요`,
		removed: (count) => `${count}개를 영구 삭제했어요`,
		emptied: "휴지통을 비웠어요",
		blank: { title: "휴지통이 비었습니다", description: "지운 글과 파일이 여기에 모입니다." },
	},
	ai: {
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
