/** 화면들의 말(목록 · 편집기 · 설정 · 미디어 · 휴지통 · 키). 한국어가 기준이고 영어는 같은 모양이다. */
export interface ScreenMessages {
	list: {
		status: string;
		title: string;
		name: string;
		locales: string;
		updated: string;
		addColumn: string;
		search: string;
		searchPlaceholder: string;
		newEntry: string;
		newMenu: string;
		fromTemplate: string;
		untitled: string;
		range: (from: number, to: number, total: number) => string;
		perPage: (size: number) => string;
		count: (count: number) => string;
		selected: (count: number) => string;
		moveToFolder: string;
		publish: string;
		unpublish: string;
		toTrash: string;
		clearSelection: string;
		open: string;
		duplicate: string;
		more: string;
		filterStatus: string;
		filterLocale: string;
		filterSearch: string;
		addFilter: string;
		emptyTitle: string;
		emptyBody: string;
		noMatchTitle: string;
		noMatchBody: string;
		clearFilters: string;
		previous: string;
		next: string;
		statusLabels: { published: string; draft: string; changed: string };
	};
	editor: {
		back: string;
		draft: string;
		draftNote: string;
		published: string;
		publishedNote: (date: string) => string;
		neverPublished: string;
		saved: string;
		save: string;
		preview: string;
		publish: string;
		settings: string;
		readOnly: string;
		editDraft: string;
		addLocale: string;
		source: string;
		chat: string;
		chatEmptyTitle: string;
		chatEmptyBody: string;
		askPlaceholder: string;
		thinking: string;
		suggestion: string;
		marked: string;
		change: string;
		remove: string;
		accept: string;
		discard: string;
		reply: string;
		entrySettings: string;
		slug: string;
		summary: string;
		folder: string;
		noFolder: string;
		cover: string;
		addCover: string;
		tags: string;
		author: string;
		seo: string;
		notFoundTitle: string;
		notFoundBody: string;
		backToList: string;
	};
	settings: {
		title: string;
		tabs: { site: string; languages: string; collections: string; admin: string };
		siteName: string;
		siteUrl: string;
		description: string;
		defaultLocale: string;
		locales: string;
		addLocale: string;
		collections: string;
		fields: (count: number) => string;
		adminLanguage: string;
		screenMode: string;
		account: string;
		changes: (count: number) => string;
		revert: string;
		save: string;
		aiNote: string;
	};
	media: {
		title: string;
		name: string;
		type: string;
		size: string;
		uses: string;
		added: string;
		empty: string;
		upload: string;
	};
	trash: {
		title: string;
		name: string;
		kind: string;
		trashed: string;
		restore: string;
		deleteForever: string;
		empty: string;
		emptyTrash: string;
		unnamed: string;
		kinds: { entry: string; folder: string; media: string };
	};
	keys: {
		title: string;
		name: string;
		service: string;
		key: string;
		added: string;
		add: string;
		empty: string;
		remove: string;
	};
	error: { title: string; retry: string };
}

export const koScreens: ScreenMessages = {
	list: {
		status: "상태",
		title: "제목",
		name: "이름",
		locales: "언어",
		updated: "수정한 날",
		addColumn: "열 더하기",
		search: "검색",
		searchPlaceholder: "제목이나 슬러그로 찾기",
		newEntry: "새 글",
		newMenu: "새 글 갈래",
		fromTemplate: "템플릿으로 시작",
		untitled: "제목 없음",
		range: (from, to, total) => `${from}–${to} / ${total}편`,
		perPage: (size) => `${size}개씩`,
		count: (count) => `${count}편`,
		selected: (count) => `${count}개 선택`,
		moveToFolder: "폴더로 옮기기",
		publish: "발행",
		unpublish: "발행 취소",
		toTrash: "휴지통으로",
		clearSelection: "고르기 풀기",
		open: "열기",
		duplicate: "복제",
		more: "더 보기",
		filterStatus: "상태",
		filterLocale: "언어",
		filterSearch: "검색",
		addFilter: "필터",
		emptyTitle: "아직 글이 없어요",
		emptyBody: "첫 글을 써 보세요.",
		noMatchTitle: "조건에 맞는 글이 없어요",
		noMatchBody: "필터를 바꾸거나 지워 보세요.",
		clearFilters: "필터 모두 지우기",
		previous: "이전 쪽",
		next: "다음 쪽",
		statusLabels: { published: "발행됨", draft: "초안", changed: "바뀜" },
	},
	editor: {
		back: "글 목록",
		draft: "초안",
		draftNote: "고치는 중",
		published: "발행본",
		publishedNote: (date) => `${date} 발행`,
		neverPublished: "발행 전",
		saved: "2분 전에 저장함",
		save: "저장",
		preview: "미리보기",
		publish: "발행",
		settings: "글 설정",
		readOnly: "발행본은 읽기만 할 수 있어요.",
		editDraft: "초안 고치기",
		addLocale: "언어 더하기",
		source: "원문",
		chat: "monti",
		chatEmptyTitle: "무엇을 도와드릴까요?",
		chatEmptyBody: "글을 다듬거나 번역하거나 설정을 채워 달라고 해 보세요.",
		askPlaceholder: "monti에게 부탁하기",
		thinking: "생각하는 중",
		suggestion: "제안",
		marked: "본문에 표시했어요",
		change: "바꾸기",
		remove: "빼기",
		accept: "적용",
		discard: "버리기",
		reply: "답하기",
		entrySettings: "글 설정",
		slug: "슬러그",
		summary: "요약",
		folder: "폴더",
		noFolder: "폴더 없음",
		cover: "표지",
		addCover: "표지 고르기",
		tags: "태그",
		author: "글쓴이",
		seo: "검색 노출",
		notFoundTitle: "글을 찾을 수 없어요",
		notFoundBody: "지워졌거나 주소가 틀렸을 수 있어요.",
		backToList: "목록으로",
	},
	settings: {
		title: "설정",
		tabs: { site: "사이트", languages: "언어", collections: "컬렉션", admin: "관리자" },
		siteName: "사이트 이름",
		siteUrl: "사이트 주소",
		description: "사이트 설명",
		defaultLocale: "기본 언어",
		locales: "번역 언어",
		addLocale: "언어 더하기",
		collections: "컬렉션",
		fields: (count) => `필드 ${count}개`,
		adminLanguage: "관리자 언어",
		screenMode: "화면 모드",
		account: "계정",
		changes: (count) => `바뀐 것 ${count}개`,
		revert: "되돌리기",
		save: "저장",
		aiNote: "monti가 채운 값은 저장하면 보통 색으로 돌아가요.",
	},
	media: {
		title: "미디어",
		name: "이름",
		type: "종류",
		size: "크기",
		uses: "쓰인 곳",
		added: "올린 날",
		empty: "아직 올린 파일이 없어요",
		upload: "올리기",
	},
	trash: {
		title: "휴지통",
		name: "이름",
		kind: "종류",
		trashed: "버린 날",
		restore: "되살리기",
		deleteForever: "영구 삭제",
		empty: "휴지통이 비었어요",
		emptyTrash: "휴지통 비우기",
		unnamed: "이름 없음",
		kinds: { entry: "글", folder: "폴더", media: "미디어" },
	},
	keys: {
		title: "API 키",
		name: "이름",
		service: "서비스",
		key: "키",
		added: "넣은 날",
		add: "키 넣기",
		empty: "아직 넣은 키가 없어요",
		remove: "빼기",
	},
	error: { title: "불러오지 못했어요", retry: "다시 시도" },
};

export const enScreens: ScreenMessages = {
	list: {
		status: "Status",
		title: "Title",
		name: "Name",
		locales: "Languages",
		updated: "Updated",
		addColumn: "Add column",
		search: "Search",
		searchPlaceholder: "Find by title or slug",
		newEntry: "New",
		newMenu: "More ways to start",
		fromTemplate: "Start from a template",
		untitled: "Untitled",
		range: (from, to, total) => `${from}–${to} of ${total}`,
		perPage: (size) => `${size} per page`,
		count: (count) => String(count),
		selected: (count) => `${count} selected`,
		moveToFolder: "Move to folder",
		publish: "Publish",
		unpublish: "Unpublish",
		toTrash: "Move to trash",
		clearSelection: "Clear selection",
		open: "Open",
		duplicate: "Duplicate",
		more: "More",
		filterStatus: "Status",
		filterLocale: "Language",
		filterSearch: "Search",
		addFilter: "Filter",
		emptyTitle: "No entries yet",
		emptyBody: "Write the first one.",
		noMatchTitle: "Nothing matches",
		noMatchBody: "Change or clear the filters.",
		clearFilters: "Clear all filters",
		previous: "Previous page",
		next: "Next page",
		statusLabels: { published: "Published", draft: "Draft", changed: "Changed" },
	},
	editor: {
		back: "Entries",
		draft: "Draft",
		draftNote: "Editing",
		published: "Published",
		publishedNote: (date) => `Published ${date}`,
		neverPublished: "Not published",
		saved: "Saved 2 min ago",
		save: "Save",
		preview: "Preview",
		publish: "Publish",
		settings: "Entry settings",
		readOnly: "The published version is read-only.",
		editDraft: "Edit draft",
		addLocale: "Add language",
		source: "Source",
		chat: "monti",
		chatEmptyTitle: "How can I help?",
		chatEmptyBody: "Ask to polish, translate or fill in settings.",
		askPlaceholder: "Ask monti",
		thinking: "Thinking",
		suggestion: "Suggestion",
		marked: "Marked in the text",
		change: "Change",
		remove: "Remove",
		accept: "Apply",
		discard: "Discard",
		reply: "Reply",
		entrySettings: "Entry settings",
		slug: "Slug",
		summary: "Summary",
		folder: "Folder",
		noFolder: "No folder",
		cover: "Cover",
		addCover: "Choose cover",
		tags: "Tags",
		author: "Author",
		seo: "Search appearance",
		notFoundTitle: "Entry not found",
		notFoundBody: "It may have been deleted, or the address is wrong.",
		backToList: "Back to list",
	},
	settings: {
		title: "Settings",
		tabs: { site: "Site", languages: "Languages", collections: "Collections", admin: "Admin" },
		siteName: "Site name",
		siteUrl: "Site address",
		description: "Description",
		defaultLocale: "Default language",
		locales: "Translations",
		addLocale: "Add language",
		collections: "Collections",
		fields: (count) => `${count} fields`,
		adminLanguage: "Admin language",
		screenMode: "Screen mode",
		account: "Account",
		changes: (count) => `${count} changes`,
		revert: "Revert",
		save: "Save",
		aiNote: "Values monti filled in turn normal once saved.",
	},
	media: {
		title: "Media",
		name: "Name",
		type: "Type",
		size: "Size",
		uses: "Used in",
		added: "Added",
		empty: "No files yet",
		upload: "Upload",
	},
	trash: {
		title: "Trash",
		name: "Name",
		kind: "Kind",
		trashed: "Trashed",
		restore: "Restore",
		deleteForever: "Delete forever",
		empty: "Trash is empty",
		emptyTrash: "Empty trash",
		unnamed: "Unnamed",
		kinds: { entry: "Entry", folder: "Folder", media: "Media" },
	},
	keys: {
		title: "API keys",
		name: "Name",
		service: "Service",
		key: "Key",
		added: "Added",
		add: "Add key",
		empty: "No keys yet",
		remove: "Remove",
	},
	error: { title: "Couldn't load", retry: "Try again" },
};
