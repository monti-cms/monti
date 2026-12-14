import type { ErrorCode } from "@monti-cms/core";
import { elapsed, fileSize, MINUTE, shortDate } from "./format.ts";

/** 관리자 화면의 말 한 벌. 한국어가 기준이고 영어(`en.ts`)는 같은 모양이다. */
export interface Messages {
	nav: {
		menu: string;
		content: string;
		manage: string;
		media: string;
		trash: string;
		tools: string;
		settings: string;
		openSidebar: string;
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
		createItem: (label: string) => string;
		createMenu: string;
		/** 템플릿 메뉴 항목(`공지 틀로 시작하기`). */
		fromTemplate: (name: string) => string;
		noTemplates: string;
		newFolder: string;
		parentFolder: string;
		duplicate: string;
		duplicated: string;
		undo: string;
		trashPublishedTitle: string;
		trashPublishedNote: string;
		askAi: string;
		importEntries: string;
		importTitle: string;
		importPlaceholder: string;
		importSubmit: string;
		imported: (count: number) => string;
		newFolderTitle: string;
		folderName: string;
		folderNamePlaceholder: string;
		folderCreate: string;
		folderCreated: string;
		renameFolder: string;
		renameFolderTitle: string;
		folderSave: string;
		folderRenamed: string;
		folderEmptyError: string;
		folderConflictError: string;
		trashFolderTitle: string;
		trashFolderNote: string;
		folderTrashed: string;
		restored: string;
		filterAll: string;
		filterClear: string;
		filtersCount: (count: number) => string;
		filterRemove: (label: string) => string;
		statusLabels: { draft: string; changed: string; published: string; untranslated: string };
		columns: { status: string; title: string; slug: string; locales: string; created: string; updated: string };
		/** 열 고르기 팝오버의 이름. */
		columnsTitle: string;
		columnsButton: string;
		/** 열 너비·차례·숨김을 처음 값으로 되돌리는 버튼. */
		resetColumns: string;
		/** 열 너비 조절 손잡이의 접근성 이름. */
		resizeColumn: (label: string) => string;
		/** 열을 앞/뒤로 옮기는 버튼의 접근성 이름. */
		moveColumnUp: (label: string) => string;
		moveColumnDown: (label: string) => string;
		untitled: string;
		noSlug: string;
		selectAll: string;
		select: (title: string) => string;
		more: string;
		open: string;
		toTrash: string;
		noFolder: string;
		moved: string;
		folderMoved: string;
		published: string;
		unpublished: string;
		trashed: (count: number) => string;
		bulk: {
			toolbarLabel: string;
			selectedCount: (count: number) => string;
			move: string;
			publish: string;
			unpublish: string;
			toTrash: string;
			clear: string;
		};
		sortAsc: string;
		sortDesc: string;
		breadcrumbMore: string;
		searchScopeAll: string;
		empty: { title: string; description: string };
		noMatch: { title: string; description: string; clear: string };
		/** 바닥의 범위(`1–25 / 26편`). */
		range: (from: number, to: number, total: number) => string;
		pageSize: string;
		perPage: (size: number) => string;
		previous: string;
		next: string;
		viewMode: string;
		viewList: string;
		viewSheet: string;
		folderButton: string;
		folderRoot: string;
		localeLabel: string;
		searchPlaceholder: string;
		searchClose: string;
		loadErrorTitle: string;
		retry: string;
		loading: string;
		booleanYes: string;
		booleanNo: string;
		bulkSummary: (ok: number, fail: number) => string;
	};
	editor: {
		back: string;
		/** 저장한 지 얼마나 됐는지(`2분 전에 저장함`). */
		savedAgo: (ms: number) => string;
		/** 제안 카드의 말 시각(`방금`, `1분 전`). */
		ago: (ms: number) => string;
		save: string;
		saving: string;
		saved: string;
		savedShort: string;
		unsaved: string;
		unsavedShort: string;
		leaveTitle: string;
		leaveNote: string;
		leaveConfirm: string;
		revertPublished: string;
		revertPublishedTitle: string;
		revertPublishedNote: string;
		revertedPublished: string;
		validationTitleRequired: string;
		validationSlugDuplicate: string;
		validationMissing: (fields: string) => string;
		validationLinkInvalid: string;
		notFoundTitle: string;
		notFoundDescription: string;
		loadErrorTitle: string;
		bodyPlaceholder: string;
		codeLanguage: string;
		publishChanged: string;
		publishMenu: string;
		viewPublished: string;
		backToDraft: string;
		revertToThis: string;
		publishedAtMeta: (date: string) => string;
		versionLabel: string;
		publishedReadonlyNote: string;
		conflict: {
			title: string;
			mine: string;
			latest: string;
			keepMine: string;
			loadLatest: string;
			resolved: string;
		};
		preview: string;
		settings: string;
		publish: string;
		published: string;
		title: string;
		titlePlaceholder: string;
		body: string;
		untranslated: string;
		translate: {
			title: string;
			description: string;
			action: string;
			startManual: string;
			prompt: (locale: string) => string;
			sourceViewLabel: string;
			sourceViews: { off: string; side: string; paired: string };
			sourcePaneMeta: (locale: string, published: boolean) => string;
			sourceLabel: (locale: string) => string;
			targetLabel: (locale: string) => string;
			bannerChangedTitle: string;
			bannerChangedMeta: (count: number) => string;
			keepAll: string;
			bannerUnpublished: string;
			openSource: string;
			inlineTranslateAll: string;
			outdatedCount: (count: number) => string;
			synced: string;
			markers: { changed: string; added: string; removed: string; keep: string; undecided: string };
			card: {
				changedTitle: string;
				addedTitle: string;
				removedTitle: string;
				before: string;
				after: string;
				keep: string;
				retranslate: string;
				exclude: string;
				remove: string;
			};
			blockMenu: {
				label: string;
				translate: string;
				followSource: string;
				detach: string;
				remove: string;
			};
			todosTitle: (count: number) => string;
			todoUndecided: string;
			todoChangedGroup: string;
			publishBlocked: (count: number) => string;
			trashTranslation: string;
			trashTranslationNote: string;
			trashTranslationConfirm: string;
			trashedTranslation: string;
			updatePrompt: (locale: string, text: string) => string;
		};
		card: { insert: string; changed: string };
		/** 글자를 고르면 뜨는 서식 막대. */
		toolbar: {
			label: string;
			paragraph: string;
			heading: (level: number) => string;
			bold: string;
			italic: string;
			underline: string;
			strike: string;
			code: string;
			link: string;
			linkPlaceholder: string;
			linkApply: string;
			linkRemove: string;
			ai: string;
			aiPrompt: (text: string) => string;
		};
		/** `/` 슬래시 블록 메뉴. */
		slash: {
			label: string;
			empty: string;
			items: {
				paragraph: string;
				h1: string;
				h2: string;
				h3: string;
				bulletList: string;
				orderedList: string;
				quote: string;
				codeBlock: string;
				divider: string;
				image: string;
			};
		};
		/** 바닥 상태바와 일괄 제안 막대. */
		status: {
			idle: string;
			pending: (count: number) => string;
			chars: (count: number) => string;
			rejectAll: string;
			acceptAll: string;
			prevProposal: string;
			nextProposal: string;
			addParagraph: string;
		};
		/** 상단 더보기(`⋯`) 메뉴. */
		more: {
			label: string;
			unpublish: string;
			unpublishTitle: string;
			unpublishNote: string;
			duplicate: string;
			duplicated: string;
			toTrash: string;
			trashTitle: string;
			trashNote: string;
		};
		/** 위 줄 제목 곁의 판 고르기(`초안 ∨`). */
		version: { draft: string; editing: string; published: string; publishedAt: (date: string) => string };
		panel: {
			slug: string;
			change: string;
			remove: string;
			folder: string;
			noFolder: string;
			none: string;
			removeTag: (name: string) => string;
			addTag: string;
			close: string;
			selectPlaceholder: string;
			addOption: string;
			createOption: (name: string) => string;
			noMedia: string;
		};
	};
	media: {
		count: (count: number) => string;
		search: string;
		upload: string;
		name: string;
		folder: string;
		root: string;
		type: string;
		size: string;
		created: string;
		uses: string;
		noUses: string;
		/** 파일 칸 아래의 쓰임(`글 3`, `안 씀`). */
		usedBy: (count: number) => string;
		copyUrl: string;
		copied: string;
		remove: string;
		removed: string;
		uploaded: (count: number) => string;
		closeDetail: string;
		viewGrid: string;
		viewList: string;
		kindFilter: string;
		kindAll: string;
		kindImage: string;
		kindVideo: string;
		kindAudio: string;
		kindFile: string;
		kindMedia: string;
		kindDocument: string;
		dropHint: string;
		deleteUsedTitle: string;
		deleteUsedNote: (count: number) => string;
		usageFilter: string;
		usageAll: string;
		usageUsed: string;
		usageUnused: string;
		sortLabel: string;
		sortNewest: string;
		sortName: string;
		sortSize: string;
		sortNewestOption: string;
		sortOldestOption: string;
		sortNameOption: string;
		sortNameDescOption: string;
		sortSizeOption: string;
		sortSizeAscOption: string;
		replace: string;
		replaced: string;
		renamed: string;
		fileSection: string;
		infoSection: string;
		templateLabel: string;
		range: (from: number, to: number, total: number) => string;
		pageSize: string;
		perPage: (size: number) => string;
		uploadError: (filename: string) => string;
		uploadPartialError: (succeeded: number, failedNames: readonly string[]) => string;
		loadErrorTitle: string;
		bulkSelectedCount: (count: number) => string;
		filesTrashed: (count: number) => string;
		newFolder: string;
		selectAll: string;
		select: (name: string) => string;
		moved: string;
		empty: { title: string; description: string };
		noMatch: { title: string; description: string; clear: string };
	};
	settings: {
		tabs: { site: string; languages: string; collections: string; admin: string };
		dirty: (count: number) => string;
		revert: string;
		save: string;
		saved: string;
		site: {
			nameTitle: string;
			name: string;
			voiceTitle: string;
			voice: string;
			urlTitle: string;
			localeInUrl: string;
			never: string;
			translated: string;
			always: string;
		};
		review: { title: string; description: string; confirm: string };
		languages: {
			title: string;
			source: string;
			done: (done: number, total: number) => string;
			more: (name: string) => string;
			up: string;
			down: string;
			makeSource: string;
			remove: (name: string) => string;
			add: string;
		};
		collections: {
			fields: (count: number) => string;
			body: string;
			columns: { label: string; key: string; type: string; required: string };
			types: Record<string, string>;
		};
		admin: {
			screen: string;
			language: string;
			pet: string;
			toolsTitle: string;
			toolsDescription: string;
			formatBarTab: string;
			blockMenuTab: string;
			resetTools: string;
			visibleCount: (count: number) => string;
			previewTitle: string;
			previewFormatHint: string;
			previewSlashHint: string;
			toggleTool: (label: string) => string;
			account: string;
			signOut: string;
		};
	};
	keys: {
		count: (count: number) => string;
		create: string;
		columns: { name: string; service: string; key: string; created: string };
		more: (name: string) => string;
		edit: string;
		updated: string;
		remove: string;
		removeTitle: (name: string) => string;
		removeNote: string;
		removed: string;
		added: string;
		form: {
			service: string;
			serviceSearch: string;
			customService: string;
			baseUrl: string;
			baseUrlPlaceholder: string;
			name: string;
			secret: string;
			submit: string;
			required: string;
		};
		empty: { title: string; description: string };
	};
	tools: {
		tabs: { keys: string; templates: string; data: string };
		data: { title: string; description: string; includeMedia: string; exportButton: string; exported: string };
	};
	templates: {
		create: string;
		createTitle: string;
		edit: string;
		editTitle: string;
		columns: { name: string; collection: string; updated: string };
		form: { name: string; collection: string; body: string; save: string };
		created: string;
		saved: string;
		more: (name: string) => string;
		remove: string;
		removeTitle: (name: string) => string;
		removed: string;
		empty: { title: string; description: string };
	};
	trash: {
		count: (count: number) => string;
		search: string;
		kindAll: string;
		empty: string;
		columns: { name: string; kind: string; expires: string; trashed: string };
		daysLeft: (days: number) => string;
		openRestored: string;
		previewClose: string;
		kinds: { entry: string; folder: string; media: string };
		untitled: string;
		selectAll: string;
		select: (name: string) => string;
		more: (name: string) => string;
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
		/** 편집 화면에서 연 빈 대화의 말. */
		entryEmptyDescription: string;
		suggestions: readonly string[];
		entrySuggestions: readonly string[];
		attach: string;
		attachImage: string;
		attachFile: string;
		attachEntry: string;
		detach: string;
		history: string;
		historyEmpty: string;
		copy: string;
		copied: string;
		regenerate: string;
		modelSearch: string;
		recentModels: string;
		thinkingLevel: string;
		thinkingLevels: { low: string; medium: string; high: string };
		manageKeys: string;
		noKeysTitle: string;
		noKeysDescription: string;
		queuedPrefix: string;
		approvedPartial: (approved: number, total: number) => string;
		/** 대화 속 제안 줄의 아래 줄. */
		proposalPending: string;
		proposalAccepted: string;
		proposalRejected: string;
	};
	/** core의 실패 코드(`MontiError.code`)를 화면의 말로. 코드가 없는 실패(연결 끊김)는 `unknown`. */
	errors: Record<ErrorCode | "unknown", string>;
}

/** 지난 시간(1분 안은 "방금"). */
const agoKo = (ms: number): string => (ms < MINUTE ? "방금" : elapsed(ms, "ko"));

export const ko: Messages = {
	nav: {
		menu: "관리자 메뉴",
		content: "콘텐츠",
		manage: "관리",
		media: "미디어",
		trash: "휴지통",
		tools: "도구",
		settings: "설정",
		openSidebar: "사이드바 열기 · ⌘B",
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
		search: "검색",
		create: "새 글",
		createItem: (label) => `새 ${label}`,
		createMenu: "더 많은 만들기 방법",
		fromTemplate: (name) => `${name}로 시작하기`,
		noTemplates: "템플릿이 없습니다",
		newFolder: "새 폴더",
		parentFolder: "상위 폴더로",
		duplicate: "복제",
		duplicated: "글을 복제했어요",
		undo: "되돌리기",
		trashPublishedTitle: "발행된 글을 휴지통으로 옮길까요?",
		trashPublishedNote: "공개된 글이 사이트에서 내려가고 휴지통으로 옮겨집니다.",
		askAi: "AI에게 요청",
		importEntries: "가져오기",
		importTitle: "글 가져오기",
		importPlaceholder: "한 줄에 제목 하나씩 적거나 JSON 배열을 붙여 넣으세요",
		importSubmit: "가져오기",
		imported: (count) => `${count}편을 가져왔어요`,
		newFolderTitle: "새 폴더 만들기",
		folderName: "폴더 이름",
		folderNamePlaceholder: "예: 공지",
		folderCreate: "만들기",
		folderCreated: "폴더를 만들었어요",
		renameFolder: "이름 바꾸기",
		renameFolderTitle: "폴더 이름 바꾸기",
		folderSave: "저장",
		folderRenamed: "폴더 이름을 바꿨어요",
		folderEmptyError: "폴더 이름을 입력해 주세요.",
		folderConflictError: "같은 이름의 폴더가 이미 있습니다.",
		trashFolderTitle: "폴더를 휴지통으로 옮길까요?",
		trashFolderNote: "폴더와 안의 항목이 휴지통으로 옮겨집니다.",
		folderTrashed: "폴더를 휴지통으로 옮겼어요",
		restored: "되돌렸어요",
		filterAll: "모두",
		filterClear: "모두 지우기",
		filtersCount: (count) => `필터 ${count}개`,
		filterRemove: (label) => `${label} 필터 지우기`,
		statusLabels: { draft: "초안", changed: "바뀜", published: "발행됨", untranslated: "미번역" },
		columns: { status: "상태", title: "제목", slug: "주소", locales: "언어", created: "생성일", updated: "수정일" },
		columnsTitle: "열 보기 · 순서",
		columnsButton: "열 설정",
		resetColumns: "초기화",
		resizeColumn: (label) => `${label} 열 너비 조절`,
		moveColumnUp: (label) => `${label} 열 앞으로`,
		moveColumnDown: (label) => `${label} 열 뒤로`,
		untitled: "제목 없음",
		noSlug: "주소 없음",
		selectAll: "이 쪽 모두 고르기",
		select: (title) => `${title} 고르기`,
		more: "더보기",
		open: "열기",
		toTrash: "휴지통으로",
		noFolder: "폴더 밖으로",
		moved: "글을 옮겼어요",
		folderMoved: "폴더를 옮겼어요",
		published: "발행했어요",
		unpublished: "발행을 취소했어요",
		trashed: (count) => `${count}편을 휴지통으로 옮겼어요`,
		bulk: {
			toolbarLabel: "일괄 작업",
			selectedCount: (count) => `${count}개 선택`,
			move: "폴더로 옮기기",
			publish: "발행",
			unpublish: "발행 취소",
			toTrash: "휴지통으로",
			clear: "고르기 풀기",
		},
		sortAsc: "오름차순 정렬",
		sortDesc: "내림차순 정렬",
		breadcrumbMore: "상위 폴더 보기",
		searchScopeAll: "전체에서 검색",
		empty: { title: "아직 글이 없습니다", description: "첫 글을 쓰면 여기에 모입니다." },
		noMatch: { title: "맞는 글이 없습니다", description: "찾는 말이나 상태를 바꿔 보세요.", clear: "필터 지우기" },
		range: (from, to, total) => `${from}–${to} / ${total.toLocaleString("ko")}편`,
		pageSize: "한 쪽에 보일 수",
		perPage: (size) => `${size}개씩`,
		previous: "이전 쪽",
		next: "다음 쪽",
		viewMode: "보기 방식",
		viewList: "목록 보기",
		viewSheet: "시트 보기",
		folderButton: "폴더",
		folderRoot: "최상위",
		localeLabel: "콘텐츠 언어",
		searchPlaceholder: "검색",
		searchClose: "검색 닫기",
		loadErrorTitle: "목록을 불러오지 못했어요",
		retry: "다시 시도",
		loading: "불러오는 중…",
		booleanYes: "예",
		booleanNo: "아니오",
		bulkSummary: (ok, fail) => `${ok}건 완료, ${fail}건 실패`,
	},
	editor: {
		back: "글 목록",
		savedAgo: (ms) => (ms < MINUTE ? "방금 저장함" : `${agoKo(ms)}에 저장함`),
		ago: agoKo,
		save: "저장",
		saving: "저장 중",
		saved: "저장했어요",
		savedShort: "저장됨",
		unsaved: "저장 전 변경 있음",
		unsavedShort: "저장 안 됨",
		leaveTitle: "저장하지 않고 나갈까요?",
		leaveNote: "방금 고친 내용이 사라집니다.",
		leaveConfirm: "나가기",
		revertPublished: "발행본으로 되돌리기",
		revertPublishedTitle: "초안을 발행본으로 되돌릴까요?",
		revertPublishedNote: "발행 후 고친 초안 내용이 발행본으로 바뀝니다.",
		revertedPublished: "발행본으로 초안을 되돌렸어요",
		validationTitleRequired: "제목(이름)을 먼저 입력해 주세요.",
		validationSlugDuplicate: "같은 주소(slug)를 쓰는 글이 이미 있습니다.",
		validationMissing: (fields) => `발행하려면 먼저 채워야 할 항목이 있습니다: ${fields}`,
		validationLinkInvalid: "허용되지 않는 링크 주소입니다.",
		notFoundTitle: "글을 찾을 수 없습니다",
		notFoundDescription: "삭제되었거나 주소가 바뀌었을 수 있습니다.",
		loadErrorTitle: "글을 불러오지 못했어요",
		bodyPlaceholder: "내용을 쓰거나 / 를 입력해 블록을 넣으세요…",
		codeLanguage: "언어",
		publishChanged: "변경 발행",
		publishMenu: "발행 및 글 작업",
		viewPublished: "발행본 보기",
		backToDraft: "초안으로 돌아가기",
		revertToThis: "이 버전으로 되돌리기",
		publishedAtMeta: (date) => `${date} 발행`,
		versionLabel: "판 고르기",
		publishedReadonlyNote: "발행본 · 읽기 전용",
		conflict: {
			title: "동시 수정 충돌 비교",
			mine: "내 수정본",
			latest: "최신본",
			keepMine: "내 수정본 유지",
			loadLatest: "최신본 불러오기",
			resolved: "충돌을 정리했어요",
		},
		preview: "미리보기",
		settings: "글 설정",
		publish: "발행하기",
		published: "발행했어요",
		title: "제목",
		titlePlaceholder: "제목 없음",
		body: "본문",
		untranslated: "번역 전",
		translate: {
			title: "아직 번역하지 않았어요",
			description: "monti에게 초안을 맡기거나 원문을 보며 직접 번역을 시작할 수 있습니다.",
			action: "번역",
			startManual: "직접 번역 시작하기",
			prompt: (locale) => `이 글을 ${locale}로 자연스럽게 번역해 줘`,
			sourceViewLabel: "원문",
			sourceViews: { off: "끔", side: "옆 창", paired: "나란히" },
			sourcePaneMeta: (locale, published) =>
				published ? `${locale} 원문 발행본 · 읽기 전용` : `${locale} 원문 · 아직 발행 안 함 · 읽기 전용`,
			sourceLabel: (locale) => `원문 · ${locale}`,
			targetLabel: (locale) => `번역 · ${locale}`,
			bannerChangedTitle: "원문 변경",
			bannerChangedMeta: (count) => `${count}곳`,
			keepAll: "모두 번역 유지",
			bannerUnpublished: "원문에 발행하지 않은 변경이 있습니다",
			openSource: "원문 열기",
			inlineTranslateAll: "번역",
			outdatedCount: (count) => `원문 바뀜 ${count}곳`,
			synced: "원문과 일치함",
			markers: {
				changed: "변경",
				added: "추가",
				removed: "삭제",
				keep: "원문 따름",
				undecided: "정하지 않음",
			},
			card: {
				changedTitle: "원문 변경",
				addedTitle: "원문 추가",
				removedTitle: "원문 삭제",
				before: "전",
				after: "후",
				keep: "번역 유지",
				retranslate: "다시 번역",
				exclude: "빼기",
				remove: "지우기",
			},
			blockMenu: {
				label: "블록 선택지",
				translate: "번역",
				followSource: "원문 따르기",
				detach: "따로 고치기",
				remove: "지우기",
			},
			todosTitle: (count) => `할 일 ${count}`,
			todoUndecided: "정하지 않은 블록",
			todoChangedGroup: "원문 변경",
			publishBlocked: (count) => `정하지 않은 블록 ${count}개가 남아 있어 발행할 수 없습니다.`,
			trashTranslation: "이 번역 휴지통으로",
			trashTranslationNote: "원문은 그대로 남습니다.",
			trashTranslationConfirm: "이 번역을 휴지통으로 옮길까요?",
			trashedTranslation: "번역을 휴지통으로 옮겼어요",
			updatePrompt: (locale, text) => `원문이 바뀐 아래 문단을 ${locale}로 다시 맞춰 줘:\n"${text}"`,
		},
		card: { insert: "넣을 글", changed: "바뀐 뒤" },
		toolbar: {
			label: "글자 서식",
			paragraph: "본문",
			heading: (level) => `제목 ${level}`,
			bold: "굵게",
			italic: "기울임",
			underline: "밑줄",
			strike: "취소선",
			code: "코드",
			link: "링크",
			linkPlaceholder: "https://…",
			linkApply: "넣기",
			linkRemove: "풀기",
			ai: "AI",
			aiPrompt: (text) => `다음 문장을 더 자연스럽게 다듬어 줘:\n"${text}"`,
		},
		slash: {
			label: "블록 넣기",
			empty: "맞는 블록이 없습니다",
			items: {
				paragraph: "본문",
				h1: "제목 1",
				h2: "제목 2",
				h3: "제목 3",
				bulletList: "글머리 목록",
				orderedList: "번호 목록",
				quote: "인용",
				codeBlock: "코드 블록",
				divider: "구분선",
				image: "그림",
			},
		},
		status: {
			idle: "할 일 없음",
			pending: (count) => `제안 ${count}개 남음`,
			chars: (count) => `${count.toLocaleString("ko")}자`,
			rejectAll: "모두 버리기",
			acceptAll: "모두 받기",
			prevProposal: "이전 제안",
			nextProposal: "다음 제안",
			addParagraph: "여기를 눌러 문단 이어 쓰기 (또는 / 로 블록 넣기)",
		},
		more: {
			label: "더보기",
			unpublish: "발행 취소",
			unpublishTitle: "발행을 취소할까요?",
			unpublishNote: "블로그에 공개 중인 글이 내려가고 초안으로 돌아갑니다. 언제든 다시 발행할 수 있어요.",
			duplicate: "글 복제",
			duplicated: "글을 복제했어요",
			toTrash: "휴지통으로",
			trashTitle: "이 글을 휴지통으로 옮길까요?",
			trashNote: "휴지통에서 언제든 다시 되살릴 수 있습니다.",
		},
		version: { draft: "초안", editing: "고치는 중", published: "발행본", publishedAt: (date) => `${date} 발행` },
		panel: {
			slug: "주소",
			change: "바꾸기",
			remove: "빼기",
			folder: "폴더",
			noFolder: "폴더 밖",
			none: "없음",
			removeTag: (name) => `${name} 빼기`,
			addTag: "추가",
			close: "글 설정 닫기",
			selectPlaceholder: "선택",
			addOption: "추가",
			createOption: (name) => `"${name}" 새로 만들기`,
			noMedia: "선택된 미디어가 없습니다",
		},
	},
	media: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		search: "파일 이름으로 찾기",
		upload: "올리기",
		name: "이름",
		folder: "폴더",
		root: "폴더 밖",
		type: "종류",
		size: "크기",
		created: "올린 날",
		uses: "쓰는 곳",
		noUses: "아직 쓰는 곳이 없습니다",
		usedBy: (count) => (count === 0 ? "안 씀" : `글 ${count}`),
		copyUrl: "주소 복사",
		copied: "주소를 복사했어요",
		remove: "휴지통으로",
		removed: "파일을 휴지통으로 옮겼어요",
		uploaded: (count) => `${count}개를 올렸어요`,
		closeDetail: "파일 상세 닫기",
		viewGrid: "격자로 보기",
		viewList: "목록으로 보기",
		kindFilter: "종류",
		kindAll: "모두",
		kindImage: "이미지",
		kindVideo: "동영상",
		kindAudio: "오디오",
		kindFile: "파일",
		kindMedia: "영상 · 소리",
		kindDocument: "문서 · 기타",
		dropHint: "끌어다 놓아도 올라가요",
		deleteUsedTitle: "글에서 쓰는 파일을 휴지통으로 옮길까요?",
		deleteUsedNote: (count) => `${count}곳에서 이 파일을 쓰고 있습니다. 옮기면 본문에서 보이지 않습니다.`,
		usageFilter: "쓰임",
		usageAll: "모든 쓰임",
		usageUsed: "쓰는 중",
		usageUnused: "안 씀",
		sortLabel: "정렬 기준",
		sortNewest: "올린 날",
		sortName: "이름",
		sortSize: "크기",
		sortNewestOption: "올린 날 · 최근부터",
		sortOldestOption: "올린 날 · 오래된 순",
		sortNameOption: "이름 · 가나다순",
		sortNameDescOption: "이름 · 역순",
		sortSizeOption: "크기 · 큰 순",
		sortSizeAscOption: "크기 · 작은 순",
		replace: "파일 교체",
		replaced: "파일을 교체했어요",
		renamed: "파일 이름을 바꿨어요",
		fileSection: "파일",
		infoSection: "정보",
		templateLabel: "템플릿",
		range: (from, to, total) => `${from}–${to} / ${total.toLocaleString("ko")}개`,
		pageSize: "페이지당 파일 수",
		perPage: (size) => `${size}개씩`,
		uploadError: (filename) => `${filename} 올리기에 실패했습니다`,
		uploadPartialError: (succeeded, failedNames) =>
			succeeded > 0
				? `${succeeded}개를 올렸고 ${failedNames.join(", ")} 올리기에 실패했습니다`
				: `${failedNames.join(", ")} 올리기에 실패했습니다`,
		loadErrorTitle: "미디어를 불러오지 못했습니다",
		bulkSelectedCount: (count) => `${count}개 선택`,
		filesTrashed: (count) => `${count}개를 휴지통으로 옮겼어요`,
		newFolder: "새 폴더",
		selectAll: "모두 고르기",
		select: (name) => `${name} 고르기`,
		moved: "폴더를 옮겼어요",
		empty: { title: "아직 파일이 없습니다", description: "올린 파일이 여기에 모입니다." },
		noMatch: { title: "맞는 파일이 없습니다", description: "다른 이름이나 종류로 찾아보세요.", clear: "필터 지우기" },
	},
	settings: {
		tabs: { site: "사이트", languages: "언어", collections: "컬렉션", admin: "관리자" },
		dirty: (count) => `변경 사항 ${count}`,
		revert: "모두 되돌리기",
		save: "저장하고 적용",
		saved: "설정을 저장했어요",
		site: {
			nameTitle: "이름",
			name: "사이트 이름",
			voiceTitle: "글 쓰는 방식",
			voice: "말투와 규칙",
			urlTitle: "공개 주소",
			localeInUrl: "주소에 언어 표시",
			never: "안 함",
			translated: "번역만",
			always: "항상",
		},
		review: {
			title: "구조 변경을 적용할까요?",
			description: "언어나 공개 주소 규칙을 바꾸면 기존 번역과 링크에 영향을 줍니다.",
			confirm: "변경 적용",
		},
		languages: {
			title: "콘텐츠 언어",
			source: "원문",
			done: (done, total) => `번역 ${done} / ${total}`,
			more: (name) => `${name} 더 보기`,
			up: "위로",
			down: "아래로",
			makeSource: "원문으로 정하기",
			remove: (name) => `${name} 빼기`,
			add: "언어 추가",
		},
		collections: {
			fields: (count) => `칸 ${count}개`,
			body: "본문",
			columns: { label: "이름", key: "키", type: "종류", required: "필수" },
			types: {
				text: "글자",
				number: "숫자",
				boolean: "켜고 끄기",
				date: "날짜",
				select: "고르기",
				media: "파일",
				relation: "연결",
				richtext: "서식 글",
				conditional: "조건",
			},
		},
		admin: {
			screen: "화면",
			language: "화면 언어",
			pet: "Monti 펫",
			toolsTitle: "편집기 도구",
			toolsDescription: "글자 서식 막대와 / 블록 메뉴의 순서와 보이기. 이 브라우저에만 적용됩니다.",
			formatBarTab: "서식 막대",
			blockMenuTab: "/ 블록 메뉴",
			resetTools: "기본값으로 되돌리기",
			visibleCount: (count) => `보이는 항목 · ${count}`,
			previewTitle: "미리보기",
			previewFormatHint: "글자를 고르면 뜨는 막대",
			previewSlashHint: "/ 를 치면 뜨는 메뉴",
			toggleTool: (label) => `${label} 보이기`,
			account: "계정",
			signOut: "로그아웃",
		},
	},
	keys: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		create: "키 추가",
		columns: { name: "이름", service: "서비스", key: "키", created: "넣은 날" },
		more: (name) => `${name} 더 보기`,
		edit: "키 바꾸기",
		updated: "키를 바꿨어요",
		remove: "지우기",
		removeTitle: (name) => `«${name}» 키를 지울까요?`,
		removeNote: "이 키를 쓰던 AI 기능이 멈춥니다.",
		removed: "키를 지웠어요",
		added: "키를 넣었어요",
		form: {
			service: "서비스",
			serviceSearch: "서비스 찾기",
			customService: "OpenAI 호환 직접 입력",
			baseUrl: "호환 주소 (Base URL)",
			baseUrlPlaceholder: "https://api.example.com/v1",
			name: "이름",
			secret: "키",
			submit: "넣기",
			required: "채워 주세요.",
		},
		empty: { title: "아직 API 키가 없습니다", description: "AI 서비스의 키를 넣으면 여기에 모입니다." },
	},
	tools: {
		tabs: { keys: "API 키", templates: "템플릿", data: "데이터" },
		data: {
			title: "데이터 백업",
			description: "글, 폴더, 템플릿, 설정을 JSON 백업 파일로 내려받습니다.",
			includeMedia: "미디어 목록 포함",
			exportButton: "백업 받기",
			exported: "백업 파일을 내려받았어요",
		},
	},
	templates: {
		create: "새 템플릿",
		createTitle: "새 템플릿 만들기",
		edit: "고치기",
		editTitle: "템플릿 고치기",
		columns: { name: "이름", collection: "컬렉션", updated: "고친 날" },
		form: { name: "이름", collection: "컬렉션", body: "기본 본문", save: "저장" },
		created: "템플릿을 만들었어요",
		saved: "템플릿을 저장했어요",
		more: (name) => `${name} 더 보기`,
		remove: "지우기",
		removeTitle: (name) => `«${name}» 템플릿을 지울까요?`,
		removed: "템플릿을 지웠어요",
		empty: { title: "아직 템플릿이 없습니다", description: "새 글을 시작할 본문을 모아 둡니다." },
	},
	trash: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		search: "이름으로 찾기",
		kindAll: "모든 종류",
		empty: "휴지통 비우기",
		columns: { name: "이름", kind: "종류", expires: "남은 기간", trashed: "지운 날" },
		daysLeft: (days) => (days <= 0 ? "곧 삭제" : days === 1 ? "1일 남음" : `${days}일 남음`),
		openRestored: "열기",
		previewClose: "미리보기 닫기",
		kinds: { entry: "글", folder: "폴더", media: "파일" },
		untitled: "이름 없음",
		selectAll: "모두 고르기",
		select: (name) => `${name} 고르기`,
		more: (name) => `${name} 더 보기`,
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
		placeholder: "monti에게 부탁하기",
		send: "보내기",
		stop: "멈추기",
		thinking: "생각하는 중",
		emptyTitle: "안녕하세요, monti예요",
		emptyDescription: "무엇을 도와드릴까요?",
		entryEmptyDescription: "이 글에서 무엇을 도와드릴까요?",
		suggestions: ["초안 글 모아 보기", "태그 정리하기", "요약 없는 글 찾기"],
		entrySuggestions: ["더 짧고 담백하게 다듬기", "제목 후보 지어 보기", "요약 써 보기", "English로 옮기기"],
		attach: "붙이기",
		attachImage: "사진",
		attachFile: "파일",
		attachEntry: "이 글 맥락 붙이기",
		detach: "빼기",
		history: "이전 대화",
		historyEmpty: "저장된 이전 대화가 없습니다",
		copy: "복사",
		copied: "복사했어요",
		regenerate: "다시 만들기",
		modelSearch: "모델 찾기",
		recentModels: "최근",
		thinkingLevel: "생각",
		thinkingLevels: { low: "짧게", medium: "보통", high: "깊게" },
		manageKeys: "API 키 관리",
		noKeysTitle: "연결된 AI 키가 없어요",
		noKeysDescription: "도구 → API 키에서 AI 서비스 키를 넣으면 monti를 바로 쓸 수 있습니다.",
		queuedPrefix: "끝나면 보냄",
		approvedPartial: (approved, total) => `${total}건 중 ${approved}건 승인됨`,
		proposalPending: "본문에 표시했어요",
		proposalAccepted: "받았어요",
		proposalRejected: "버렸어요",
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
