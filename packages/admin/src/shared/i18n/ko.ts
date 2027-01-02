import type { ErrorCode } from "@monti-cms/core";
import { dateTime, elapsed, fileSize, MINUTE, shortDate } from "./format.ts";

/** 상태와 공개에 쓰는 말. 본문이 있는 글은 `발행`, 본문이 없는 항목은 `공개`로 부른다. */
export interface PublishCopy {
	/** 목록 머리의 글 · 항목 수(`26편` · `8개`). */
	count: (count: number) => string;
	statusLabels: { draft: string; changed: string; published: string; untranslated: string };
	/** 목록의 메뉴와 일괄 작업 막대. */
	publish: string;
	/** 편집 화면의 주 단추. 초안이 공개된 것과 다르면 `publishChanged`다. */
	publishNow: string;
	publishChanged: string;
	/** 주 단추 옆 메뉴의 이름. */
	menu: string;
	republishNow: string;
	viewPublished: string;
	revert: string;
	revertTitle: string;
	revertNote: string;
	reverted: string;
	unpublish: string;
	unpublishTitle: string;
	unpublishNote: string;
	published: string;
	unpublished: string;
	publishStale: string;
	unpublishStale: string;
	/** 공개된 내용을 볼 때 제목 옆에 서는 말. 시각을 모르면 `publishedVersion`이다. */
	publishedAt: (date: string) => string;
	publishedVersion: string;
	missing: (fields: string) => string;
	duplicate: string;
	duplicated: string;
	trashTitle: string;
	trashPublishedTitle: string;
	trashPublishedNote: string;
	removeLocaleNote: string;
}

/** 끌어서 차례를 바꾸는 목록이 스크린 리더에 읽어 주는 말. */
export interface DragMessages {
	instructions: string;
	pickedUp: (name: string) => string;
	movedOver: (active: string, over: string) => string;
	dropped: (active: string, over: string) => string;
	cancelled: (name: string) => string;
}

/** 관리자 화면의 말 한 벌. 한국어가 기준이고 영어(`en.ts`)는 같은 모양이다. */
export interface Messages {
	nav: {
		media: string;
		trash: string;
		tools: string;
		settings: string;
		openSidebar: string;
		closeSidebar: string;
	};
	theme: { label: string; system: string; light: string; dark: string };
	pages: { media: string };
	/** 값을 이 언어의 말로. */
	format: { date: (date: string | Date) => string; size: (bytes: number) => string };
	cancel: string;
	signIn: {
		email: string;
		password: string;
		submit: string;
		required: string;
		invalidEmail: string;
		credentials: string;
		locked: string;
		other: string;
		sessionLoadError: string;
	};
	publishCopy: { post: PublishCopy; item: PublishCopy };
	list: {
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
		duplicate: string;
		undo: string;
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
		restoredAsDraft: string;
		filterAll: string;
		filterClear: string;
		filterRemove: (label: string) => string;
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
		select: (title: string) => string;
		more: string;
		open: string;
		toTrash: string;
		noFolder: string;
		moved: string;
		folderMoved: string;
		trashed: (count: number) => string;
		bulk: {
			toolbarLabel: string;
			selectedCount: (count: number) => string;
			move: string;
			moveCount: (count: number) => string;
			toTrash: string;
			toTrashCount: (count: number) => string;
			clear: string;
			moved: (count: number) => string;
			trashed: (count: number) => string;
			trashTitle: (count: number) => string;
		};
		sortAsc: string;
		sortDesc: string;
		breadcrumbMore: string;
		searchScopeAll: string;
		empty: { title: string; description: string };
		noMatch: { title: string; description: string; clear: string };
		/** 목록 끝의 이어 불러오기 단추(미디어와 피커도 쓴다). */
		loadMore: string;
		loadMoreError: string;
		/** 원문이 바뀐 번역 글의 제목 옆 배지. */
		outdated: string;
		viewMode: string;
		viewList: string;
		viewSheet: string;
		folderButton: string;
		folderRoot: string;
		searchPlaceholder: string;
		searchClose: string;
		loadErrorTitle: string;
		refreshErrorTitle: string;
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
		/** 고르기를 기다리는 막대에서 고른 글자를 확정하는 단추. */
		modeConfirm: string;
		/** 본문에 경고가 남은 채 발행하려 할 때의 확인 창. */
		publishCheck: { title: string; count: (label: string, count: number) => string; confirm: string; back: string };
		/** 제안 카드의 말 시각(`방금`, `1분 전`). */
		ago: (ms: number) => string;
		save: string;
		saving: string;
		saved: string;
		savedShort: string;
		unsavedShort: string;
		leaveTitle: string;
		leaveNote: string;
		leaveConfirm: string;
		validationTitleRequired: string;
		validationSlugDuplicate: string;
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
		backToDraft: string;
		revertToThis: string;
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
				resize: string;
				source: string;
				align: string;
			};
			/** 원문 제목 위 메타 줄의 언어이자 닫힌 원문 칸을 여는 단추 이름(`원문 · 한국어`). */
			sourceLabel: (locale: string) => string;
			closeSource: string;
			/** `확인할 일` 창의 번역 항목: 갈래 이름과 본문 블록 줄의 이름. */
			issues: { outdated: string; unseen: string; removed: string; body: string };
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
				keepTranslation: string;
				deleteTranslation: string;
				/** 원문을 번역 본문에 그대로 넣는 단추. */
				copy: string;
				/** 연결된 번역 블록을 원문으로 덮어쓰는 단추. */
				overwrite: string;
			};
			field: { source: string; confirm: string; changed: string; unseen: string };
			/** 글이 그대로인데 서식이나 그림만 바뀐 원문의 앞뒤 모습. */
			before: string;
			after: string;
			loadErrorTitle: string;
			start: string;
			startTitle: (locale: string) => string;
			unknownLocale: string;
			slugCleared: string;
			mediaOmitted: (blocks: { position: string; type: "image" | "file" }[]) => string;
			setSourceTitle: (locale: string) => string;
			setSourceNote: string;
			removeTitle: (locale: string) => string;
			removeConfirm: string;
			/** 빈 원문 값. */
			emptyValue: string;
			missingEntry: string;
			dateTime: (date: string | Date) => string;
		};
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
			/** 막대에 다 서지 못한 맞춤 마크를 모은 단추. */
			more: string;
			ai: string;
			aiPrompt: (text: string) => string;
		};
		/** `/` 슬래시 블록 메뉴. */
		slash: {
			label: string;
			empty: string;
			groups: { basic: string; media: string; advanced: string; custom: string; plugin: string };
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
		/** 사이트의 맞춤 블록. */
		custom: {
			edit: string;
			remove: string;
			outer: string;
			add: string;
			addChild: (type: string) => string;
			insert: string;
			applyMark: string;
			editMark: string;
			/** 사이트의 전용 편집 UI를 그리지 못했고 자동 폼도 없다. */
			editorFailed: string;
			removeMark: string;
			failed: string;
			required: string;
			invalid: string;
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
		toTrash: string;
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
			/** 꼭 채워야 하는 칸의 이름 옆 표시. */
			required: string;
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
		uploadError: (filename: string) => string;
		uploadFailureCount: (succeeded: number, failed: number) => string;
		uploadMimeError: (filename: string) => string;
		uploadSizeError: (filename: string, min: number, max: number) => string;
		uploadNoticeClose: string;
		loadErrorTitle: string;
		detailRefreshError: string;
		newFolder: string;
		select: (name: string) => string;
		moved: string;
		empty: { title: string; description: string };
		/** 파일 저장소를 설정하지 않은 사이트의 미디어 화면. */
		noStorage: { title: string; description: string };
		noMatch: { title: string; description: string; clear: string };
		missing: string;
		/** 미디어를 고르는 창. */
		picker: { title: string; imageTitle: string; choose: string; imageOnly: string; close: string };
	};
	settings: {
		tabs: { site: string; languages: string; collections: string; admin: string };
		revert: string;
		save: string;
		saved: string;
		loadErrorTitle: string;
		readOnly: string;
		devOnlyNote: string;
		/** 화면 머리에서 저장하지 않은 변경을 펼쳐 보는 목록. `label`은 탭의 변경 점의 뜻으로도 쓴다. */
		changes: {
			label: string;
			count: (count: number) => string;
			kinds: Record<
				| "siteName"
				| "localeSource"
				| "localeAdded"
				| "localeRemoved"
				| "localeReordered"
				| "collectionAdded"
				| "collectionEdited"
				| "collectionBodyOff"
				| "collectionRemoved"
				| "collectionsReordered"
				| "fieldAdded"
				| "fieldEdited"
				| "fieldRemoved"
				| "branchRemoved"
				| "fieldsReordered",
				string
			>;
		};
		/** 저장하면 지워지거나 크게 달라지는 것을 모아 묻는 창. */
		confirm: {
			title: string;
			impacts: Record<
				"source" | "locale" | "collection" | "body" | "field" | "branch",
				{ action: string; note: (fields: number) => string }
			>;
		};
		site: {
			name: string;
			namePlaceholder: string;
			nameRequired: string;
		};
		languages: {
			title: string;
			source: string;
			more: (name: string) => string;
			up: string;
			down: string;
			makeSource: string;
			/** 충돌 뒤 원문을 서버의 것으로 남겼을 때 오류 뒤에 붙는 말. */
			sourceKept: (name: string) => string;
			remove: (name: string) => string;
			add: string;
			search: string;
			searchEmpty: string;
			typeCode: string;
			backToSearch: string;
			codeLabel: string;
			codePlaceholder: string;
			codeProblems: Record<"empty" | "invalid" | "duplicate", string>;
		};
		collections: {
			nav: string;
			create: string;
			createConfirm: string;
			view: { label: string; info: string; fields: string };
			/** 필드들을 글 편집 화면처럼 채워 보는 패널과 그것을 여는 버튼. */
			preview: { open: string; title: string; close: string };
			icon: {
				label: string;
				/** 아이콘을 고르지 않은 상태. */
				fallback: string;
				search: string;
				empty: string;
				categories: Record<"writing" | "organize" | "media" | "tech" | "people" | "business" | "living", string>;
			};
			label: string;
			key: string;
			keyPlaceholder: string;
			description: string;
			body: string;
			bodyOn: string;
			bodyOff: string;
			required: string;
			type: string;
			target: string;
			many: string;
			max: string;
			maxChars: (max: number) => string;
			yes: string;
			no: string;
			empty: { title: string; description: string };
			emptyFields: string;
			emptyBranch: string;
			types: {
				text: string;
				number: string;
				boolean: string;
				date: string;
				select: string;
				media: string;
				relation: string;
				conditional: string;
			};
			addField: string;
			addSubfield: string;
			titleField: string;
			titleFieldNote: string;
			newField: string;
			newFieldIn: (branch: string) => string;
			addFieldIn: (branch: string) => string;
			when: { before: string; after: string };
			branches: string;
			toggleBranches: (field: string, count: number, expanded: boolean) => string;
			option: { list: string; name: string; add: string };
			branch: { list: string; name: string; add: string };
			removeName: (name: string) => string;
			more: (name: string) => string;
			reorder: (name: string) => string;
			up: string;
			down: string;
			remove: string;
			removeCollection: string;
			problems: {
				key: Record<
					"empty" | "characters" | "numeric" | "reserved" | "duplicate" | "unsavedRemoval" | "tooLong",
					string
				>;
				option: { empty: string; duplicate: string; none: string };
				branch: { empty: string; none: string };
				max: string;
				target: string;
				missing: string;
				structure: string;
			};
			/** 새로 만드는 폼을 마치지 않고 저장하려 할 때의 안내. */
			finishCreate: Record<"collection" | "field", string>;
			drag: DragMessages;
		};
		admin: {
			screen: string;
			language: string;
			languages: { ko: string; en: string };
			account: string;
			signOut: string;
		};
	};
	keys: {
		count: (count: number) => string;
		register: string;
		/** `name`은 서비스가 하나인 플러그인이면 서비스, 여럿이면 플러그인의 이름이다. */
		registerFor: (name: string) => string;
		add: string;
		addFor: (name: string) => string;
		/** 서비스가 하나인 플러그인의 `Resend · 등록된 키 없음`. */
		noKeys: string;
		/** 서비스가 여럿인 플러그인에 키가 없을 때의 한 줄. */
		noPluginKeys: string;
		editTitle: string;
		close: string;
		service: string;
		more: (name: string) => string;
		check: string;
		checking: string;
		checkOk: string;
		checkBadRequest: string;
		checkNotFound: string;
		checkStoredNotFound: string;
		checkError: string;
		edit: string;
		updated: string;
		remove: string;
		removeTitle: string;
		removeNote: string;
		removed: string;
		added: string;
		duplicateError: string;
		loadErrorTitle: string;
		form: {
			provider: string;
			name: string;
			namePlaceholder: string;
			baseUrl: string;
			baseUrlPlaceholder: string;
			baseUrlInvalid: string;
			secret: string;
			secretPlaceholder: string;
			secretEditPlaceholder: string;
			secretForMove: string;
			/** 버튼 줄 왼쪽에 서는 연결 확인 성공 글. 영어 버튼 곁에도 한 줄에 들어갈 만큼 짧아야 한다. */
			verified: string;
			showSecret: string;
			hideSecret: string;
			submit: string;
			save: string;
			required: string;
		};
		orphans: { title: string; description: string };
		empty: { title: string; description: string };
	};
	tools: {
		tabs: { keys: string; templates: string };
	};
	templates: {
		count: (count: number) => string;
		search: string;
		collectionFilter: string;
		collectionAll: string;
		create: string;
		edit: string;
		backToList: string;
		columns: { name: string; collection: string; updated: string };
		form: { name: string; namePlaceholder: string; collection: string; save: string; nameRequired: string };
		created: string;
		saved: string;
		duplicateError: string;
		more: (name: string) => string;
		remove: string;
		removeTitle: (name: string) => string;
		removeNote: string;
		removed: string;
		loadErrorTitle: string;
		notFoundTitle: string;
		notFoundDescription: string;
		noBodyCollectionsTitle: string;
		noBodyCollectionsDescription: string;
		empty: { title: string; description: string };
		noMatch: { title: string; description: string; clear: string };
	};
	trash: {
		count: (count: number) => string;
		search: string;
		kindFilter: string;
		kindAll: string;
		empty: string;
		columns: { name: string; kind: string; trashed: string };
		kinds: { entry: string; folder: string; media: string };
		collectionFolder: (label: string) => string;
		mediaFolder: string;
		untitled: string;
		select: (name: string) => string;
		more: (name: string) => string;
		restore: string;
		restoreCount: (count: number) => string;
		remove: string;
		removeCount: (count: number) => string;
		removeSingleTitle: (name: string) => string;
		removeTitle: (count: number) => string;
		removeNote: string;
		removeFolderNote: string;
		emptyTitle: string;
		emptyNote: (count: number) => string;
		emptyFolderNote: (count: number) => string;
		restoredEntry: string;
		restoredFolder: string;
		restored: (count: number) => string;
		restoredWithEntries: (count: number) => string;
		removed: (count: number) => string;
		emptied: string;
		deleteMissingError: string;
		loadErrorTitle: string;
		blank: { title: string; description: string };
		noMatch: { title: string; description: string; clear: string };
	};
	/** core의 실패 코드(`MontiError.code`)를 화면의 말로. 코드가 없는 실패(연결 끊김)는 `unknown`. */
	/** 앱 공통 상태 줄과 그 단추가 여는 우하단 창. */
	statusBar: {
		issues: string;
		close: string;
		drag: DragMessages;
	};
	/** 플러그인 페이지·팝업의 오류 격리와 없는 페이지 안내. */
	plugin: {
		notFoundTitle: string;
		errorTitle: string;
		retry: string;
	};
	errors: Record<ErrorCode | "unknown", string>;
}

/** 지난 시간(1분 안은 "방금"). */
const agoKo = (ms: number): string => (ms < MINUTE ? "방금" : elapsed(ms, "ko"));

export const ko: Messages = {
	nav: {
		media: "미디어",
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
		required: "채워 주세요.",
		invalidEmail: "이메일 형식이 맞지 않아요.",
		credentials: "이메일 또는 비밀번호가 맞지 않아요.",
		locked: "1분 뒤에 다시 시도해 주세요.",
		other: "로그인하지 못했어요. 다시 시도해 주세요.",
		sessionLoadError: "세션을 확인하지 못했어요",
	},
	publishCopy: {
		post: {
			count: (count) => `${count.toLocaleString("ko")}편`,
			statusLabels: { draft: "초안", changed: "바뀜", published: "발행됨", untranslated: "미번역" },
			publish: "발행",
			publishNow: "발행하기",
			publishChanged: "변경 발행",
			menu: "발행 및 글 작업",
			republishNow: "현재 시각으로 다시 발행",
			viewPublished: "발행본 보기",
			revert: "발행본으로 되돌리기",
			revertTitle: "초안을 발행본으로 되돌릴까요?",
			revertNote: "발행 후 고친 초안 내용이 발행본으로 바뀌어요.",
			reverted: "발행본으로 초안을 되돌렸어요",
			unpublish: "발행 취소",
			unpublishTitle: "발행을 취소할까요?",
			unpublishNote: "공개 중인 글이 방문자 화면에서 내려가고 초안으로 돌아가요.",
			published: "발행했어요",
			unpublished: "발행을 취소했어요",
			publishStale: "다른 곳에서 글이 바뀌어 발행하지 못했어요.",
			unpublishStale: "다른 곳에서 글이 바뀌어 발행을 취소하지 못했어요.",
			publishedAt: (date) => `${date} 발행`,
			publishedVersion: "발행본",
			missing: (fields) => `발행하려면 먼저 채워야 할 항목이 있어요: ${fields}`,
			duplicate: "글 복제",
			duplicated: "글을 복제했어요",
			trashTitle: "이 글을 휴지통으로 옮길까요?",
			trashPublishedTitle: "발행된 글을 휴지통으로 옮길까요?",
			trashPublishedNote: "공개된 글이 사이트에서 내려가고 휴지통으로 옮겨져요.",
			removeLocaleNote: "이 언어의 발행본도 함께 삭제되고 되돌릴 수 없어요.",
		},
		item: {
			count: (count) => `${count.toLocaleString("ko")}개`,
			statusLabels: { draft: "초안", changed: "바뀜", published: "공개됨", untranslated: "미번역" },
			publish: "공개",
			publishNow: "공개하기",
			publishChanged: "변경 공개",
			menu: "공개 및 항목 작업",
			republishNow: "현재 시각으로 다시 공개",
			viewPublished: "공개본 보기",
			revert: "공개본으로 되돌리기",
			revertTitle: "초안을 공개본으로 되돌릴까요?",
			revertNote: "공개 후 고친 초안 내용이 공개본으로 바뀌어요.",
			reverted: "공개본으로 초안을 되돌렸어요",
			unpublish: "공개 취소",
			unpublishTitle: "공개를 취소할까요?",
			unpublishNote: "공개 중인 항목이 방문자 화면에서 내려가고 초안으로 돌아가요.",
			published: "공개했어요",
			unpublished: "공개를 취소했어요",
			publishStale: "다른 곳에서 내용이 바뀌어 공개하지 못했어요.",
			unpublishStale: "다른 곳에서 내용이 바뀌어 공개를 취소하지 못했어요.",
			publishedAt: (date) => `${date} 공개`,
			publishedVersion: "공개본",
			missing: (fields) => `공개하려면 먼저 채워야 할 항목이 있어요: ${fields}`,
			duplicate: "복제",
			duplicated: "항목을 복제했어요",
			trashTitle: "이 항목을 휴지통으로 옮길까요?",
			trashPublishedTitle: "공개된 항목을 휴지통으로 옮길까요?",
			trashPublishedNote: "공개된 항목이 사이트에서 내려가고 휴지통으로 옮겨져요.",
			removeLocaleNote: "이 언어의 공개본도 함께 삭제되고 되돌릴 수 없어요.",
		},
	},
	list: {
		search: "검색",
		create: "새 글",
		createItem: (label) => `새 ${label}`,
		createMenu: "더 많은 만들기 방법",
		fromTemplate: (name) => `${name}로 시작하기`,
		startFromTemplate: "템플릿으로 시작하기",
		noTemplates: "템플릿이 없어요",
		newFolder: "새 폴더",
		parentFolder: "상위 폴더로",
		duplicate: "복제",
		undo: "되돌리기",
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
		restoredAsDraft: "되돌렸어요 (발행된 글은 초안으로 돌아가요)",
		filterAll: "모두",
		filterClear: "모두 지우기",
		filterRemove: (label) => `${label} 필터 지우기`,
		columns: { status: "상태", title: "제목", slug: "주소", locales: "언어", created: "생성일", updated: "수정일" },
		columnsTitle: "열 보기 · 순서",
		columnsButton: "열 설정",
		resetColumns: "초기화",
		resizeColumn: (label) => `${label} 열 너비 조절`,
		moveColumnUp: (label) => `${label} 열 앞으로`,
		moveColumnDown: (label) => `${label} 열 뒤로`,
		untitled: "제목 없음",
		noSlug: "주소 없음",
		select: (title) => `${title} 고르기`,
		more: "더보기",
		open: "열기",
		toTrash: "휴지통으로",
		noFolder: "폴더 밖으로",
		moved: "글을 옮겼어요",
		folderMoved: "폴더를 옮겼어요",
		trashed: (count) => `${count}편을 휴지통으로 옮겼어요`,
		bulk: {
			toolbarLabel: "일괄 작업",
			selectedCount: (count) => `${count}개 선택`,
			move: "폴더로 옮기기",
			moveCount: (count) => `${count.toLocaleString("ko")}개 폴더로 옮기기`,
			toTrash: "휴지통으로",
			toTrashCount: (count) => `${count.toLocaleString("ko")}개 휴지통으로`,
			clear: "고르기 풀기",
			moved: (count) => `${count}개를 옮겼어요`,
			trashed: (count) => `${count}개를 휴지통으로 옮겼어요`,
			trashTitle: (count) => `${count}개를 휴지통으로 옮길까요?`,
		},
		sortAsc: "오름차순 정렬",
		sortDesc: "내림차순 정렬",
		breadcrumbMore: "상위 폴더 보기",
		searchScopeAll: "전체에서 검색",
		empty: { title: "아직 글이 없어요", description: "첫 글을 쓰면 여기에 모여요." },
		noMatch: { title: "맞는 글이 없어요", description: "찾는 말이나 상태를 바꿔 보세요.", clear: "필터 지우기" },
		loadMore: "더 보기",
		loadMoreError: "더 불러오지 못했어요",
		outdated: "원문 바뀜",
		viewMode: "보기 방식",
		viewList: "목록 보기",
		viewSheet: "시트 보기",
		folderButton: "폴더",
		folderRoot: "최상위",
		searchPlaceholder: "검색",
		searchClose: "검색 닫기",
		loadErrorTitle: "목록을 불러오지 못했어요",
		refreshErrorTitle: "최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.",
		retry: "다시 시도",
		loading: "불러오는 중…",
		booleanYes: "예",
		booleanNo: "아니요",
		bulkSummary: (ok, fail) => `${ok}건 완료, ${fail}건 실패`,
	},
	editor: {
		back: "글 목록",
		modeConfirm: "선택",
		publishCheck: {
			title: "그대로 발행할까요?",
			count: (label, count) => `${label} ${count}건`,
			confirm: "그대로 발행",
			back: "돌아가서 확인",
		},
		savedAgo: (ms) => (ms < MINUTE ? "방금 저장함" : `${agoKo(ms)}에 저장함`),
		ago: agoKo,
		save: "저장",
		saving: "저장 중",
		saved: "저장했어요",
		savedShort: "저장됨",
		unsavedShort: "저장 안 됨",
		leaveTitle: "저장하지 않고 나갈까요?",
		leaveNote: "방금 고친 내용이 사라져요.",
		leaveConfirm: "나가기",
		validationTitleRequired: "제목(이름)을 먼저 입력해 주세요.",
		validationSlugDuplicate: "같은 주소(slug)를 쓰는 글이 이미 있어요.",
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
		backToDraft: "초안으로 돌아가기",
		revertToThis: "이 버전으로 되돌리기",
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
				resize: "원문 칸 너비 조절",
				source: "원문",
				align: "행 맞춤",
			},
			sourceLabel: (locale) => `원문 · ${locale}`,
			closeSource: "원문 닫기",
			issues: { outdated: "원문 바뀜", unseen: "미확인", removed: "원문 삭제", body: "본문" },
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
				keepTranslation: "번역 유지",
				deleteTranslation: "번역 삭제",
				copy: "원문 그대로 넣기",
				overwrite: "원문으로 덮어쓰기",
			},
			field: { source: "원문", confirm: "확인", changed: "바뀜", unseen: "미확인" },
			before: "이전 원문",
			after: "현재 원문",
			loadErrorTitle: "원문을 불러오지 못했어요",
			start: "번역 시작하기",
			startTitle: (locale) => `아직 ${locale} 번역이 없어요`,
			unknownLocale: "사이트에서 쓰지 않는 언어예요",
			slugCleared: "같은 주소를 쓰는 글이 있어 주소를 비워 두었어요",
			mediaOmitted: (blocks) =>
				`사용할 수 없는 원문 블록을 제외했어요: ${blocks.map(({ position, type }) => `${position}번 ${type === "image" ? "이미지" : "파일"}`).join(", ")}`,
			setSourceTitle: (locale) => `${locale}를 원문 언어로 바꿀까요?`,
			setSourceNote: "모든 언어의 원문 확인 기록이 초기화돼요.",
			removeTitle: (locale) => `${locale} 번역을 지울까요?`,
			removeConfirm: "지우기",
			emptyValue: "—",
			missingEntry: "찾을 수 없는 글",
			dateTime: (date) => dateTime(date, "ko"),
		},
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
			more: "더 보기",
			ai: "AI",
			aiPrompt: (text) => `다음 문장을 더 자연스럽게 다듬어 줘:\n"${text}"`,
		},
		slash: {
			label: "블록 넣기",
			empty: "맞는 블록이 없어요",
			groups: { basic: "기본", media: "미디어", advanced: "고급", custom: "맞춤 블록", plugin: "플러그인" },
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
		custom: {
			edit: "속성 편집",
			remove: "지우기",
			outer: "바깥 블록 고르기",
			add: "추가",
			addChild: (type) => `${type} 추가`,
			insert: "넣기",
			applyMark: "적용",
			editMark: "수정",
			editorFailed: "편집 창을 열지 못했어요",
			removeMark: "제거",
			failed: "이 블록을 그리지 못했어요",
			required: "값을 입력해 주세요",
			invalid: "쓸 수 없는 값이에요",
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
		toTrash: "휴지통으로",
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
			required: "필수",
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
		uploadError: (filename) => `${filename} 파일을 올리지 못했어요`,
		uploadFailureCount: (succeeded, failed) => `${succeeded}개 올림 · ${failed}개 실패`,
		uploadMimeError: (filename) => `${filename}: 허용되지 않는 파일 형식이에요.`,
		uploadSizeError: (filename, min, max) =>
			`${filename}: 파일 크기는 ${min.toLocaleString("ko")}–${max.toLocaleString("ko")}바이트여야 해요.`,
		uploadNoticeClose: "업로드 오류 닫기",
		loadErrorTitle: "미디어를 불러오지 못했어요",
		detailRefreshError: "최신 파일 정보를 불러오지 못했어요. 이전 정보를 표시하고 있어요.",
		newFolder: "새 폴더",
		select: (name) => `${name} 고르기`,
		moved: "폴더를 옮겼어요",
		empty: { title: "아직 파일이 없어요", description: "올린 파일이 여기에 모여요." },
		noStorage: { title: "파일 저장소가 설정되지 않았어요", description: "저장소가 있어야 파일을 올릴 수 있어요." },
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
		revert: "되돌리기",
		save: "저장",
		saved: "설정을 저장했어요",
		loadErrorTitle: "설정을 불러오지 못했어요",
		readOnly: "읽기 전용",
		devOnlyNote: "개발 서버에서만 수정할 수 있어요.",
		changes: {
			label: "저장 전 변경 있음",
			count: (count) => `변경 ${count.toLocaleString("ko")}건`,
			kinds: {
				siteName: "수정",
				localeSource: "원문 변경",
				localeAdded: "추가",
				localeRemoved: "삭제",
				localeReordered: "순서 변경",
				collectionAdded: "추가",
				collectionEdited: "수정",
				collectionBodyOff: "본문 끄기",
				collectionRemoved: "삭제",
				collectionsReordered: "순서 변경",
				fieldAdded: "추가",
				fieldEdited: "수정",
				fieldRemoved: "삭제",
				branchRemoved: "분기 삭제",
				fieldsReordered: "필드 순서 변경",
			},
		},
		confirm: {
			title: "이대로 저장할까요?",
			impacts: {
				source: {
					action: "원문으로 정하기",
					note: () => "새 글의 기본 언어가 바뀌고, 기존 글은 유지돼요.",
				},
				locale: {
					action: "언어 삭제",
					note: () => "언어 선택에서 숨겨지고, 저장된 번역 글은 남아요.",
				},
				collection: {
					action: "컬렉션 삭제",
					note: () => "휴지통 글까지 모두 지워지고 되돌릴 수 없어요.",
				},
				body: {
					action: "본문 끄기",
					note: () => "모든 글의 본문이 지워지고 되돌릴 수 없어요.",
				},
				field: {
					action: "필드 삭제",
					note: () => "모든 글의 이 값이 지워지고 되돌릴 수 없어요.",
				},
				branch: {
					action: "분기 삭제",
					note: (fields) =>
						fields > 0
							? `하위 필드 ${fields}개와 값이 지워지고 되돌릴 수 없어요.`
							: "이 분기를 고른 글은 다시 골라야 발행할 수 있어요.",
				},
			},
		},
		site: {
			name: "사이트 이름",
			namePlaceholder: "사이트 이름 입력",
			nameRequired: "사이트 이름을 입력해 주세요.",
		},
		languages: {
			title: "콘텐츠 언어",
			source: "원문",
			more: (name) => `${name} 더 보기`,
			up: "위로",
			down: "아래로",
			makeSource: "원문으로 정하기",
			sourceKept: (name) => `원문은 먼저 저장된 "${name}" 그대로 뒀어요.`,
			remove: (name) => `${name} 삭제`,
			add: "언어 추가",
			search: "이름이나 코드로 검색",
			searchEmpty: "맞는 언어가 없어요",
			typeCode: "직접 코드 입력",
			backToSearch: "언어 검색",
			codeLabel: "새 언어 코드",
			codePlaceholder: "예: ja, fr, en-US",
			codeProblems: {
				empty: "언어 코드를 입력해 주세요.",
				invalid: "올바른 언어 코드 형식이 아니에요.",
				duplicate: "이미 등록된 언어예요.",
			},
		},
		collections: {
			nav: "컬렉션",
			create: "새 컬렉션",
			createConfirm: "만들기",
			view: { label: "보기", info: "기본", fields: "필드" },
			preview: { open: "미리보기", title: "폼 미리보기", close: "닫기" },
			icon: {
				label: "아이콘",
				fallback: "기본값",
				search: "아이콘 찾기",
				empty: "맞는 아이콘이 없어요",
				categories: {
					writing: "글",
					organize: "분류",
					media: "미디어",
					tech: "개발",
					people: "사람",
					business: "일",
					living: "생활",
				},
			},
			label: "이름",
			key: "키",
			keyPlaceholder: "예: author_name",
			description: "설명",
			body: "본문 사용",
			bodyOn: "사용",
			bodyOff: "사용 안 함",
			required: "필수",
			type: "종류",
			target: "대상",
			many: "여러 개",
			max: "최대 글자",
			maxChars: (max) => `${max}자`,
			yes: "예",
			no: "아니요",
			empty: { title: "등록된 컬렉션이 없어요", description: "컬렉션을 만들면 여기에 모여요." },
			emptyFields: "필드가 없어요",
			emptyBranch: "비어 있음",
			types: {
				text: "텍스트",
				number: "숫자",
				boolean: "토글",
				date: "날짜",
				select: "선택",
				media: "미디어",
				relation: "관계",
				conditional: "조건부",
			},
			addField: "필드 추가",
			addSubfield: "하위 필드 추가",
			titleField: "글 제목",
			titleFieldNote: "글 목록과 편집기에서 제목으로 보여요.",
			newField: "새 필드",
			newFieldIn: (branch) => `${branch}일 때 필드`,
			addFieldIn: (branch) => `${branch}일 때 하위 필드 추가`,
			when: { before: "", after: "일 때" },
			branches: "분기",
			toggleBranches: (field, count, expanded) => `${field} 분기 ${count}개 ${expanded ? "접기" : "펼치기"}`,
			option: { list: "선택지", name: "선택지 이름", add: "선택지 추가" },
			branch: { list: "분기", name: "분기 이름", add: "분기 추가" },
			removeName: (name) => `${name} 빼기`,
			more: (name) => `${name} 더 보기`,
			reorder: (name) => `${name} 순서 바꾸기`,
			up: "위로",
			down: "아래로",
			remove: "삭제",
			removeCollection: "컬렉션 삭제",
			problems: {
				key: {
					empty: "키를 입력해 주세요",
					characters: "쓸 수 없는 글자가 있어요",
					numeric: "숫자만으로는 만들 수 없어요",
					reserved: "쓸 수 없는 키예요",
					duplicate: "이미 있는 키예요",
					unsavedRemoval: "삭제를 먼저 저장해야 다시 쓸 수 있어요",
					tooLong: "키가 너무 길어요",
				},
				option: {
					empty: "선택지를 입력해 주세요",
					duplicate: "이미 있어요",
					none: "선택지를 하나 이상 추가해 주세요",
				},
				branch: { empty: "분기를 입력해 주세요", none: "분기를 하나 이상 추가해 주세요" },
				max: "1 이상의 숫자를 입력해 주세요",
				target: "대상 컬렉션이 없어요",
				missing: "그사이 삭제되어 저장할 수 없어요",
				structure: "그사이 구조가 바뀌어 저장할 수 없어요",
			},
			finishCreate: {
				collection: "새 컬렉션을 먼저 만들거나 취소해 주세요.",
				field: "새 필드를 먼저 추가하거나 취소해 주세요.",
			},
			drag: {
				instructions: "위아래 화살표 키로 순서를 바꿀 수 있어요.",
				pickedUp: (name) => `${name}, 집었어요.`,
				movedOver: (active, over) => `${active}, ${over} 자리 위예요.`,
				dropped: (active, over) => `${active}, ${over} 자리로 옮겼어요.`,
				cancelled: (name) => `${name} 옮기기를 취소했어요.`,
			},
		},
		admin: {
			screen: "화면",
			language: "화면 언어",
			languages: { ko: "한국어", en: "English" },
			account: "계정",
			signOut: "로그아웃",
		},
	},
	keys: {
		count: (count) => `키 ${count.toLocaleString("ko")}개`,
		register: "키 등록",
		registerFor: (name) => `${name} 키 등록`,
		add: "키 추가",
		addFor: (name) => `${name} 키 추가`,
		noKeys: "등록된 키 없음",
		noPluginKeys: "등록된 키가 없어요",
		editTitle: "API 키 수정",
		close: "닫기",
		service: "서비스",
		more: (name) => `${name} 더 보기`,
		check: "연결 확인",
		checking: "확인 중…",
		checkOk: "연결을 확인했어요",
		checkBadRequest: "키를 확인하지 못했어요. 키 값이나 서버 설정을 확인해 주세요.",
		checkNotFound: "이 서비스의 연결을 확인할 수 없어요.",
		checkStoredNotFound: "키를 찾을 수 없거나 이 서비스의 연결을 확인할 수 없어요.",
		checkError: "연결을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
		edit: "수정",
		updated: "키를 수정했어요",
		remove: "삭제",
		removeTitle: "API 키를 삭제할까요?",
		removeNote: "이 키를 쓰는 기능이 멈출 수 있어요.",
		removed: "키를 삭제했어요",
		added: "키를 등록했어요",
		duplicateError: "같은 이름의 키가 이미 있어요.",
		loadErrorTitle: "API 키 목록을 불러오지 못했어요",
		form: {
			provider: "공급자",
			name: "이름",
			namePlaceholder: "예: 번역용",
			baseUrl: "Base URL",
			baseUrlPlaceholder: "https://api.moonshot.ai/v1",
			baseUrlInvalid: "계정 정보·쿼리·해시 없이 https://로 시작하는 공개 주소를 적어 주세요.",
			secret: "비밀 키",
			secretPlaceholder: "비밀 키 입력",
			secretEditPlaceholder: "바꿀 때만 입력",
			secretForMove: "공급자나 Base URL을 바꾸려면 비밀 키도 함께 입력해 주세요.",
			verified: "연결을 확인했어요",
			showSecret: "값 보기",
			hideSecret: "값 숨기기",
			submit: "등록",
			save: "저장",
			required: "채워 주세요.",
		},
		orphans: {
			title: "사용하지 않는 키",
			description: "플러그인이 제거되어 더 이상 쓰지 않는 키입니다.",
		},
		empty: {
			title: "API 키가 필요한 플러그인이 없어요",
			description: "AI 같은 플러그인을 연결하면 필요한 서비스가 여기에 나타납니다.",
		},
	},
	tools: {
		tabs: { keys: "API 키", templates: "템플릿" },
	},
	templates: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		search: "이름으로 찾기",
		collectionFilter: "컬렉션",
		collectionAll: "모두",
		create: "새 템플릿",
		edit: "편집",
		backToList: "목록으로",
		columns: { name: "이름", collection: "컬렉션", updated: "수정일" },
		form: {
			name: "이름",
			namePlaceholder: "템플릿 이름",
			collection: "컬렉션",
			save: "저장",
			nameRequired: "이름을 입력해 주세요.",
		},
		created: "템플릿을 만들었어요",
		saved: "템플릿을 저장했어요",
		duplicateError: "같은 컬렉션에 같은 이름의 템플릿이 이미 있어요.",
		more: (name) => `${name} 더 보기`,
		remove: "삭제",
		removeTitle: (name) => `"${name}" 템플릿을 삭제할까요?`,
		removeNote: "휴지통을 거치지 않고 즉시 삭제되며 복원할 수 없어요.",
		removed: "템플릿을 삭제했어요",
		loadErrorTitle: "템플릿을 불러오지 못했어요",
		notFoundTitle: "템플릿을 찾을 수 없어요",
		notFoundDescription: "삭제되었거나 잘못된 주소예요.",
		noBodyCollectionsTitle: "템플릿을 만들 수 있는 컬렉션이 없어요",
		noBodyCollectionsDescription: "본문이 있는 컬렉션이 있어야 템플릿을 만들 수 있어요.",
		empty: { title: "아직 템플릿이 없어요", description: "새 글을 시작할 본문 틀을 만들어 두세요." },
		noMatch: {
			title: "맞는 템플릿이 없어요",
			description: "검색어나 컬렉션 필터를 바꿔 보세요.",
			clear: "필터 지우기",
		},
	},
	trash: {
		count: (count) => `${count.toLocaleString("ko")}개`,
		search: "이름으로 찾기",
		kindFilter: "종류",
		kindAll: "모두",
		empty: "휴지통 비우기",
		columns: { name: "이름", kind: "종류", trashed: "지운 날" },
		kinds: { entry: "글", folder: "폴더", media: "미디어" },
		collectionFolder: (label: string) => `${label} 폴더`,
		mediaFolder: "미디어 폴더",
		untitled: "이름 없음",
		select: (name) => `${name} 고르기`,
		more: (name) => `${name} 더보기`,
		restore: "복원",
		restoreCount: (count) => `${count.toLocaleString("ko")}개 복원`,
		remove: "영구 삭제",
		removeCount: (count) => `${count.toLocaleString("ko")}개 영구 삭제`,
		removeSingleTitle: (name) => `"${name}" 항목을 영구 삭제할까요?`,
		removeTitle: (count) => `${count.toLocaleString("ko")}개를 영구 삭제할까요?`,
		removeNote: "영구 삭제하면 복원할 수 없어요.",
		removeFolderNote: "폴더와 함께 버린 항목도 영구 삭제되며 복원할 수 없어요.",
		emptyTitle: "휴지통을 비울까요?",
		emptyNote: (count) => `${count.toLocaleString("ko")}개를 모두 영구 삭제해요. 복원할 수 없어요.`,
		emptyFolderNote: (count) =>
			`${count.toLocaleString("ko")}개(폴더와 함께 버린 항목 포함)를 모두 영구 삭제해요. 복원할 수 없어요.`,
		restoredEntry: "글을 초안으로 복원했어요",
		restoredFolder: "폴더를 복원했어요 (안의 글은 초안으로 돌아가요)",
		restored: (count) => `${count.toLocaleString("ko")}개를 복원했어요`,
		restoredWithEntries: (count) => `${count.toLocaleString("ko")}개를 복원했어요 (글은 초안으로 돌아가요)`,
		removed: (count) => `${count.toLocaleString("ko")}개를 영구 삭제했어요`,
		emptied: "휴지통을 비웠어요",
		deleteMissingError: "이미 사라진 항목이 있어 삭제하지 않았어요.",
		loadErrorTitle: "휴지통을 불러오지 못했어요",
		blank: { title: "휴지통이 비었어요", description: "지운 글, 폴더, 미디어가 여기에 모여요." },
		noMatch: { title: "맞는 항목이 없어요", description: "찾는 말이나 종류를 바꿔 보세요.", clear: "필터 지우기" },
	},
	statusBar: {
		issues: "확인할 일",
		close: "닫기",
		drag: {
			instructions: "Alt 키와 좌우 화살표 키로 상태 줄 단추 순서를 바꿀 수 있어요.",
			pickedUp: (name) => `${name} 단추를 집었어요.`,
			movedOver: (active, over) => `${active} 단추를 ${over} 자리 위에 놓았어요.`,
			dropped: (active, over) => `${active} 단추를 ${over} 자리로 옮겼어요.`,
			cancelled: (name) => `${name} 단추 옮기기를 취소했어요.`,
		},
	},
	plugin: {
		notFoundTitle: "페이지를 찾을 수 없어요",
		errorTitle: "화면을 열지 못했어요",
		retry: "다시 시도",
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
