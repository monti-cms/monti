import type { ErrorCode } from "@monti-cms/core";
import { dateTime, elapsed, fileSize, MINUTE, shortDate } from "./format.ts";

/** 관리자 화면의 말 한 벌. 한국어가 기준이고 영어(`en.ts`)는 같은 모양이다. */
export interface Messages {
	nav: {
		media: string;
		agent: string;
		trash: string;
		tools: string;
		settings: string;
		openSidebar: string;
		closeSidebar: string;
	};
	theme: { label: string; system: string; light: string; dark: string };
	pages: { media: string };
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
		/** 빈 목록의 보조 버튼: 누르면 템플릿 메뉴가 열린다. */
		startFromTemplate: string;
		noTemplates: string;
		newFolder: string;
		parentFolder: string;
		/** 접힌 폴더를 모두 펼치는 토글(`폴더 12개 모두 보기`). 수는 모든 하위 폴더다. */
		showAllFolders: (count: number) => string;
		collapseFolders: string;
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
		/** 쪽당 글 수 고르기 단추의 이름. */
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
		republishNow: string;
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
		code: { language: string; copy: string; copied: string };
		/** 본문 블록 왼쪽의 손잡이와 그 메뉴. */
		handle: {
			add: string;
			grip: string;
			turnInto: string;
			align: string;
			aligns: { left: string; center: string; right: string };
			up: string;
			down: string;
			duplicate: string;
			remove: string;
		};
		/** 커서가 링크에 있을 때 뜨는 카드. */
		linkCard: { label: string; open: string; copy: string; copied: string; edit: string; unlink: string };
		publishChanged: string;
		publishMenu: string;
		viewPublished: string;
		backToDraft: string;
		revertToThis: string;
		publishedAtMeta: (date: string) => string;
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
		undo: string;
		redo: string;
		/** 본문 이미지 블록의 막대와 설정. */
		image: {
			label: string;
			alignLeft: string;
			alignCenter: string;
			alignRight: string;
			replace: string;
			settings: string;
			alt: string;
			decorative: string;
			remove: string;
			caption: string;
			captionPlaceholder: string;
			resizeLeft: string;
			resizeRight: string;
			missing: string;
		};
		/** 본문 파일 블록의 막대와 설정. */
		file: { label: string; replace: string; settings: string; name: string; remove: string; missing: string };
		/** 본문에 바로 올리는 파일. */
		upload: {
			progress: string;
			progressMeta: (percent: number) => string;
			failed: string;
			/** 올리는 중인 파일을 그만둔다. */
			cancel: string;
			/** 올리지 못한 파일을 본문에서 뺀다. */
			dismiss: string;
			/** 올리는 동안에는 발행 · 복제 · 발행본 보기를 할 수 없다. */
			wait: string;
			/** 저장하지 않은 글 없이 올리는 중인 파일만 있을 때 나가기 확인의 설명. */
			leaveNote: string;
		};
		/** 본문 표의 손잡이와 메뉴. */
		table: {
			columnMenu: (column: number) => string;
			rowMenu: (row: number) => string;
			columnLeft: string;
			columnRight: string;
			removeColumn: string;
			rowAbove: string;
			rowBelow: string;
			removeRow: string;
			addColumn: string;
			addRow: string;
			columnWidth: (column: number) => string;
			blockMenu: string;
			headerRow: string;
		};
		/** 할 일 항목의 체크박스 이름. */
		checkItem: (text: string) => string;
		footnote: {
			label: string;
			unused: string;
			remove: (number: number) => string;
			removeUnused: string;
			toBody: (number: number) => string;
			toNote: (number: number) => string;
		};
		/** 다국어 글의 언어 메뉴 · 원문 칸 · 원문 확인. 안쪽 묶음은 같은 이름의 공용 부품에 그대로 준다. */
		translation: {
			menu: { trigger: string; source: string; add: string; setSource: string; remove: string };
			split: {
				open: string;
				close: string;
				resize: string;
				source: string;
				align: string;
				alignOn: string;
				alignOff: string;
			};
			/** 원문 칸 머리(`원문 · 한국어`). */
			sourceLabel: (locale: string) => string;
			summary: {
				outdated: string;
				unseen: string;
				nextOutdated: (count: number) => string;
				nextUnseen: (count: number) => string;
			};
			block: {
				unseen: string;
				seen: string;
				outdated: string;
				excluded: string;
				link: string;
				linking: string;
				unlink: string;
				include: string;
				confirm: string;
				changed: string;
				changedTitle: string;
				close: string;
				linkBanner: string;
				linkCancel: string;
				removedBadge: string;
				removedTitle: string;
				removedBefore: string;
				keepTranslation: string;
				deleteTranslation: string;
			};
			field: { source: string; confirm: string; changed: string; unseen: string };
			/** 글이 그대로인데 서식이나 그림만 바뀐 원문의 앞뒤 모습. */
			before: string;
			after: string;
			sourcePreview: (locale: string) => string;
			readOnlyLabel: string;
			loadErrorTitle: string;
			start: string;
			startTitle: (locale: string) => string;
			unknownLocale: string;
			slugCleared: string;
			setSourceTitle: (locale: string) => string;
			setSourceNote: string;
			removeTitle: (locale: string) => string;
			removeNote: string;
			removeConfirm: string;
			/** 빈 원문 값. */
			emptyValue: string;
			missingEntry: string;
			dateTime: (date: Date) => string;
		};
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
			sup: string;
			sub: string;
			footnote: string;
			link: string;
			linkPlaceholder: string;
			linkApply: string;
			linkRemove: string;
			clear: string;
			ai: string;
			aiPrompt: (text: string) => string;
		};
		/** `/` 슬래시 블록 메뉴. */
		slash: {
			label: string;
			empty: string;
			groups: { basic: string; media: string; advanced: string };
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
				file: string;
				checklist: string;
				table: string;
				footnote: string;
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
		};
		/** 위 줄 제목 곁의 판 고르기(`초안 ∨`). */
		version: { draft: string; editing: string; published: string; publishedAt: (date: string) => string };
		panel: {
			slug: string;
			slugPlaceholder: string;
			/** 제목으로 주소를 만드는 버튼. */
			slugFromTitle: string;
			change: string;
			remove: string;
			none: string;
			removeTag: (name: string) => string;
			addTag: string;
			close: string;
			closeDetail: string;
			selectPlaceholder: string;
			emptyOptions: string;
			openOptions: (label: string) => string;
			createOption: (name: string) => string;
			noMedia: string;
			pickMedia: string;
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
		missing: string;
		/** 미디어를 고르는 창. */
		picker: { title: string; imageTitle: string; choose: string; imageOnly: string; close: string };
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
	/** core의 실패 코드(`MontiError.code`)를 화면의 말로. 코드가 없는 실패(연결 끊김)는 `unknown`. */
	errors: Record<ErrorCode | "unknown", string>;
}

/** 지난 시간(1분 안은 "방금"). */
const agoKo = (ms: number): string => (ms < MINUTE ? "방금" : elapsed(ms, "ko"));

export const ko: Messages = {
	nav: {
		media: "미디어",
		agent: "에이전트",
		trash: "휴지통",
		tools: "도구",
		settings: "설정",
		openSidebar: "사이드바 열기 · ⌘B",
		closeSidebar: "사이드바 접기 · ⌘B",
	},
	theme: { label: "화면 모드", system: "시스템", light: "밝게", dark: "어둡게" },
	pages: { media: "미디어" },
	format: { date: (date) => shortDate(date, "ko"), size: (bytes) => fileSize(bytes, "ko") },
	cancel: "취소",
	signIn: {
		email: "이메일",
		password: "비밀번호",
		submit: "로그인",
		credentials: "이메일 또는 비밀번호가 맞지 않아요.",
		locked: "1분 뒤에 다시 시도해 주세요.",
		other: "로그인하지 못했어요. 다시 시도해 주세요.",
	},
	list: {
		count: (count) => `${count.toLocaleString("ko")}편`,
		search: "검색",
		create: "새 글",
		createItem: (label) => `새 ${label}`,
		createMenu: "더 많은 만들기 방법",
		fromTemplate: (name) => `${name}로 시작하기`,
		startFromTemplate: "템플릿으로 시작하기",
		noTemplates: "템플릿이 없어요",
		newFolder: "새 폴더",
		parentFolder: "상위 폴더로",
		showAllFolders: (count) => `폴더 ${count}개 모두 보기`,
		collapseFolders: "접기",
		duplicate: "복제",
		duplicated: "글을 복제했어요",
		undo: "되돌리기",
		trashPublishedTitle: "발행된 글을 휴지통으로 옮길까요?",
		trashPublishedNote: "공개된 글이 사이트에서 내려가고 휴지통으로 옮겨져요.",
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
		folderConflictError: "같은 이름의 폴더가 이미 있어요.",
		trashFolderTitle: "폴더를 휴지통으로 옮길까요?",
		trashFolderNote: "폴더와 안의 항목이 휴지통으로 옮겨져요.",
		folderTrashed: "폴더를 휴지통으로 옮겼어요",
		restored: "되돌렸어요",
		filterAll: "모두",
		filterClear: "모두 지우기",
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
		empty: { title: "아직 글이 없어요", description: "첫 글을 쓰면 여기에 모여요." },
		noMatch: { title: "맞는 글이 없어요", description: "찾는 말이나 상태를 바꿔 보세요.", clear: "필터 지우기" },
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
		booleanNo: "아니요",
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
		leaveNote: "방금 고친 내용이 사라져요.",
		leaveConfirm: "나가기",
		republishNow: "현재 시각으로 다시 발행",
		revertPublished: "발행본으로 되돌리기",
		revertPublishedTitle: "초안을 발행본으로 되돌릴까요?",
		revertPublishedNote: "발행 후 고친 초안 내용이 발행본으로 바뀌어요.",
		revertedPublished: "발행본으로 초안을 되돌렸어요",
		validationTitleRequired: "제목(이름)을 먼저 입력해 주세요.",
		validationSlugDuplicate: "같은 주소(slug)를 쓰는 글이 이미 있어요.",
		validationMissing: (fields) => `발행하려면 먼저 채워야 할 항목이 있어요: ${fields}`,
		validationLinkInvalid: "쓸 수 없는 주소예요.",
		notFoundTitle: "글을 찾을 수 없어요",
		notFoundDescription: "휴지통으로 옮겼거나 지운 글이에요.",
		loadErrorTitle: "글을 불러오지 못했어요",
		bodyPlaceholder: "내용을 쓰거나 / 를 입력해 블록을 넣으세요…",
		code: { language: "언어", copy: "복사", copied: "복사했어요" },
		handle: {
			add: "아래에 블록 추가",
			grip: "옮기기 · 메뉴",
			turnInto: "전환",
			align: "정렬",
			aligns: { left: "왼쪽", center: "가운데", right: "오른쪽" },
			up: "위로",
			down: "아래로",
			duplicate: "복제",
			remove: "지우기",
		},
		linkCard: {
			label: "링크",
			open: "새 탭에서 열기",
			copy: "주소 복사",
			copied: "주소를 복사했어요",
			edit: "링크 수정",
			unlink: "링크 빼기",
		},
		publishChanged: "변경 발행",
		publishMenu: "발행 및 글 작업",
		viewPublished: "발행본 보기",
		backToDraft: "초안으로 돌아가기",
		revertToThis: "이 버전으로 되돌리기",
		publishedAtMeta: (date) => `${date} 발행`,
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
		undo: "되돌리기",
		redo: "다시 실행",
		image: {
			label: "이미지",
			alignLeft: "왼쪽 정렬",
			alignCenter: "가운데 정렬",
			alignRight: "오른쪽 정렬",
			replace: "이미지 바꾸기",
			settings: "이미지 설정",
			alt: "대체 텍스트",
			decorative: "장식 이미지",
			remove: "이미지 지우기",
			caption: "이미지 설명",
			captionPlaceholder: "설명 쓰기",
			resizeLeft: "왼쪽에서 크기 조절",
			resizeRight: "오른쪽에서 크기 조절",
			missing: "이미지를 찾을 수 없어요",
		},
		file: {
			label: "파일",
			replace: "파일 바꾸기",
			settings: "파일 설정",
			name: "표시 이름",
			remove: "파일 지우기",
			missing: "파일을 찾을 수 없어요",
		},
		upload: {
			progress: "올리는 중",
			progressMeta: (percent) => `올리는 중 ${percent}%`,
			failed: "올리지 못했어요",
			cancel: "올리기 취소",
			dismiss: "올리지 못한 파일 빼기",
			wait: "파일을 다 올린 뒤에 할 수 있어요",
			leaveNote: "올리는 중인 파일이 글에 들어가지 않아요.",
		},
		table: {
			columnMenu: (column) => `${column}열 메뉴`,
			rowMenu: (row) => `${row}행 메뉴`,
			columnLeft: "왼쪽에 열 추가",
			columnRight: "오른쪽에 열 추가",
			removeColumn: "열 지우기",
			rowAbove: "위에 행 추가",
			rowBelow: "아래에 행 추가",
			removeRow: "행 지우기",
			addColumn: "열 추가",
			addRow: "행 추가",
			columnWidth: (column) => `${column}열 너비`,
			blockMenu: "표 메뉴",
			headerRow: "머리글 행",
		},
		checkItem: (text) => `${text || "빈 항목"} 완료`,
		footnote: {
			label: "각주",
			unused: "본문에 없음",
			remove: (number) => `각주 ${number} 지우기`,
			removeUnused: "본문에 없는 각주 지우기",
			toBody: (number) => `각주 ${number}의 본문 자리로`,
			toNote: (number) => `각주 ${number}`,
		},
		translation: {
			menu: {
				trigger: "언어",
				source: "원문",
				add: "언어 추가",
				setSource: "원문 언어로 바꾸기",
				remove: "이 언어 지우기",
			},
			split: {
				open: "원문 보기",
				close: "원문 닫기",
				resize: "원문 칸 너비 조절",
				source: "원문",
				align: "행 맞춤",
				alignOn: "행 맞춤 켜기",
				alignOff: "행 맞춤 끄기",
			},
			sourceLabel: (locale) => `원문 · ${locale}`,
			summary: {
				outdated: "바뀜",
				unseen: "미확인",
				nextOutdated: (count) => `다음 원문 바뀜으로 이동 (${count}곳)`,
				nextUnseen: (count) => `다음 확인 안 한 곳으로 이동 (${count}곳)`,
			},
			block: {
				unseen: "미확인",
				seen: "확인함",
				outdated: "원문 바뀜",
				excluded: "번역 안 함",
				link: "연결",
				linking: "연결 취소",
				unlink: "연결 끊기",
				include: "제외 해제",
				confirm: "확인",
				changed: "바뀜",
				changedTitle: "원문이 바뀌었어요",
				close: "닫기",
				linkBanner: "연결할 번역 블록을 클릭하세요",
				linkCancel: "취소",
				removedBadge: "원문 삭제",
				removedTitle: "연결했던 원문이 삭제되었어요",
				removedBefore: "삭제된 이전 원문",
				keepTranslation: "번역 유지",
				deleteTranslation: "번역 삭제",
			},
			field: { source: "원문", confirm: "확인", changed: "바뀜", unseen: "미확인" },
			before: "이전 원문",
			after: "현재 원문",
			sourcePreview: (locale) => `원문 내용 · ${locale}`,
			readOnlyLabel: "읽기 전용",
			loadErrorTitle: "원문을 불러오지 못했어요",
			start: "번역 시작하기",
			startTitle: (locale) => `아직 ${locale} 번역이 없어요`,
			unknownLocale: "사이트에서 쓰지 않는 언어예요",
			slugCleared: "같은 주소를 쓰는 글이 있어 주소를 비워 두었어요",
			setSourceTitle: (locale) => `${locale}를 원문 언어로 바꿀까요?`,
			setSourceNote: "모든 언어의 원문 확인 기록이 초기화돼요.",
			removeTitle: (locale) => `${locale} 번역을 지울까요?`,
			removeNote: "이 언어의 발행본도 함께 삭제되고 되돌릴 수 없어요.",
			removeConfirm: "지우기",
			emptyValue: "—",
			missingEntry: "찾을 수 없는 글",
			dateTime: (date) => dateTime(date, "ko"),
		},
		translate: {
			title: "아직 번역하지 않았어요",
			description: "monti에게 초안을 맡기거나 원문을 보며 직접 번역을 시작할 수 있어요.",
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
			bannerUnpublished: "원문에 발행하지 않은 변경이 있어요",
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
			publishBlocked: (count) => `정하지 않은 블록 ${count}개가 남아 있어 발행할 수 없어요.`,
			trashTranslation: "이 번역 휴지통으로",
			trashTranslationNote: "원문은 그대로 남아요.",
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
			sup: "위첨자",
			sub: "아래첨자",
			footnote: "각주",
			link: "링크",
			linkPlaceholder: "https://…",
			linkApply: "넣기",
			linkRemove: "링크 빼기",
			clear: "서식 지우기",
			ai: "AI",
			aiPrompt: (text) => `다음 문장을 더 자연스럽게 다듬어 줘:\n"${text}"`,
		},
		slash: {
			label: "블록 넣기",
			empty: "맞는 블록이 없어요",
			groups: { basic: "기본", media: "미디어", advanced: "고급" },
			items: {
				paragraph: "문단",
				h1: "제목 1",
				h2: "제목 2",
				h3: "제목 3",
				bulletList: "목록",
				orderedList: "번호 목록",
				quote: "인용",
				codeBlock: "코드 블록",
				divider: "구분선",
				image: "이미지",
				file: "파일",
				checklist: "할 일 목록",
				table: "표",
				footnote: "각주",
			},
		},
		status: {
			idle: "할 일 없음",
			pending: (count) => `제안 ${count}개 남음`,
			chars: (count) => `${count.toLocaleString("ko")}자`,
			rejectAll: "모두 거절",
			acceptAll: "모두 수락",
			prevProposal: "이전 제안",
			nextProposal: "다음 제안",
			addParagraph: "여기를 눌러 문단 이어 쓰기 (또는 / 로 블록 넣기)",
		},
		more: {
			label: "더보기",
			unpublish: "발행 취소",
			unpublishTitle: "발행을 취소할까요?",
			unpublishNote: "공개 중인 글이 방문자 화면에서 내려가고 초안으로 돌아가요.",
			duplicate: "글 복제",
			duplicated: "글을 복제했어요",
			toTrash: "휴지통으로",
			trashTitle: "이 글을 휴지통으로 옮길까요?",
		},
		version: { draft: "초안", editing: "고치는 중", published: "발행본", publishedAt: (date) => `${date} 발행` },
		panel: {
			slug: "주소",
			slugPlaceholder: "url-slug",
			slugFromTitle: "제목으로 만들기",
			change: "바꾸기",
			remove: "빼기",
			none: "없음",
			removeTag: (name) => `${name} 빼기`,
			addTag: "추가",
			close: "글 설정 닫기",
			closeDetail: "상세 닫기",
			selectPlaceholder: "선택",
			emptyOptions: "맞는 항목이 없어요",
			openOptions: (label) => `${label} 목록 열기`,
			createOption: (name) => `"${name}" 새로 만들기`,
			noMedia: "선택된 미디어가 없어요",
			pickMedia: "미디어 선택",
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
		noUses: "아직 쓰는 곳이 없어요",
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
		deleteUsedNote: (count) => `${count}곳에서 이 파일을 쓰고 있어요. 옮기면 본문에서 보이지 않아요.`,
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
		pageSize: "페이지당 파일 수",
		perPage: (size) => `${size}개씩`,
		uploadError: (filename) => `${filename} 파일을 올리지 못했어요`,
		uploadPartialError: (succeeded, failedNames) =>
			succeeded > 0
				? `${succeeded}개를 올렸고 ${failedNames.join(", ")} 파일을 올리지 못했어요`
				: `${failedNames.join(", ")} 파일을 올리지 못했어요`,
		loadErrorTitle: "미디어를 불러오지 못했어요",
		bulkSelectedCount: (count) => `${count}개 선택`,
		filesTrashed: (count) => `${count}개를 휴지통으로 옮겼어요`,
		newFolder: "새 폴더",
		selectAll: "모두 고르기",
		select: (name) => `${name} 고르기`,
		moved: "폴더를 옮겼어요",
		empty: { title: "아직 파일이 없어요", description: "올린 파일이 여기에 모여요." },
		noMatch: { title: "맞는 파일이 없어요", description: "다른 이름이나 종류로 찾아보세요.", clear: "필터 지우기" },
		missing: "미디어를 찾을 수 없어요",
		picker: {
			title: "미디어 고르기",
			imageTitle: "이미지 고르기",
			choose: "선택",
			imageOnly: "이미지 파일만 올릴 수 있어요",
			close: "닫기",
		},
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
			description: "언어나 공개 주소 규칙을 바꾸면 기존 번역과 링크에 영향을 줘요.",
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
			toolsDescription: "글자 서식 막대와 / 블록 메뉴의 순서와 보이기. 이 브라우저에만 적용돼요.",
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
		removeNote: "이 키를 쓰던 AI 기능이 멈춰요.",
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
		empty: { title: "아직 API 키가 없어요", description: "AI 서비스의 키를 넣으면 여기에 모여요." },
	},
	tools: {
		tabs: { keys: "API 키", templates: "템플릿", data: "데이터" },
		data: {
			title: "데이터 백업",
			description: "글, 폴더, 템플릿, 설정을 JSON 백업 파일로 내려받아요.",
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
		empty: { title: "아직 템플릿이 없어요", description: "새 글을 시작할 본문을 모아 둬요." },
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
		removeNote: "영구 삭제하면 복원할 수 없어요.",
		emptyTitle: "휴지통을 비울까요?",
		emptyNote: (count) => `${count.toLocaleString("ko")}개를 모두 영구 삭제해요. 복원할 수 없어요.`,
		restored: (count) => `${count}개를 복원했어요`,
		removed: (count) => `${count}개를 영구 삭제했어요`,
		emptied: "휴지통을 비웠어요",
		blank: { title: "휴지통이 비었어요", description: "지운 글과 파일이 여기에 모여요." },
	},
	errors: {
		BAD_REQUEST: "보낸 값이 맞지 않아요.",
		UNAUTHORIZED: "로그인이 필요해요.",
		FORBIDDEN: "이 일을 할 권한이 없어요.",
		NOT_FOUND: "찾을 수 없어요.",
		CONFLICT: "그사이 다른 곳에서 먼저 저장했어요.",
		unknown: "서버에 닿지 못했어요. 다시 시도해 주세요.",
	},
};
