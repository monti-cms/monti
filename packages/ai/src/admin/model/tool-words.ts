import type { ToolWords } from "./types.ts";

// 도구마다 대화에 보일 말. 한국어는 대상 · 조사 · `~하다` 앞말로, 영어는 동사 세 꼴과 대상으로 만든다.

export function koreanWords(noun: string, particle: string, verb: string): ToolWords {
	const object = `${noun}${particle}`;
	return {
		title: `${noun} ${verb}`,
		question: `${object} ${verb}할까요?`,
		running: `${object} ${verb}하고 있어요`,
		done: `${object} ${verb}했어요`,
		failed: `${object} ${verb}하지 못했어요`,
	};
}

export function englishWords([base, doing, did]: readonly [string, string, string], object: string): ToolWords {
	const upper = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
	return {
		title: `${upper(base)} ${object}`,
		question: `${upper(base)} ${object}?`,
		running: `${upper(doing)} ${object}`,
		done: `${upper(did)} ${object}`,
		failed: `Couldn't ${base} ${object}`,
	};
}

/** `~하다`로 만들 수 없는 말. */
const koreanMove = (noun: string, particle: string, to: string): ToolWords => ({
	title: `${to} 보내기`,
	question: `${to} 보낼까요?`,
	running: `${noun}${particle} ${to} 보내고 있어요`,
	done: `${noun}${particle} ${to} 보냈어요`,
	failed: `${noun}${particle} ${to} 보내지 못했어요`,
});

export const KO_TOOL_WORDS: Record<string, ToolWords> = {
	entries_list: koreanWords("글 목록", "을", "확인"),
	entries_get: koreanWords("글", "을", "확인"),
	entries_create: koreanWords("새 글", "을", "작성"),
	entries_update: koreanWords("글", "을", "수정"),
	entries_move: koreanWords("글", "을", "이동"),
	entries_publish: koreanWords("글", "을", "발행"),
	entries_unpublish: koreanWords("글 발행", "을", "취소"),
	entries_duplicate: koreanWords("글", "을", "복제"),
	entries_replaceReferences: koreanWords("연결된 글", "을", "교체"),
	entries_addLocale: koreanWords("번역본", "을", "추가"),
	entries_removeLocale: koreanWords("번역본", "을", "삭제"),
	entries_setSourceLocale: koreanWords("원문 언어", "를", "변경"),
	translationStatus_get: koreanWords("번역 상태", "를", "확인"),
	translationStatus_list: koreanWords("번역 상태", "를", "확인"),
	translationStatus_update: koreanWords("번역 상태", "를", "수정"),
	templates_list: koreanWords("템플릿 목록", "을", "확인"),
	templates_get: koreanWords("템플릿", "을", "확인"),
	templates_create: koreanWords("새 템플릿", "을", "작성"),
	templates_update: koreanWords("템플릿", "을", "수정"),
	templates_delete: koreanWords("템플릿", "을", "삭제"),
	folders_list: koreanWords("폴더 목록", "을", "확인"),
	folders_create: koreanWords("새 폴더", "를", "추가"),
	folders_update: koreanWords("폴더", "를", "수정"),
	media_list: koreanWords("파일 목록", "을", "확인"),
	media_get: koreanWords("파일", "을", "확인"),
	media_create: koreanWords("새 파일", "을", "등록"),
	media_update: koreanWords("파일 정보", "를", "수정"),
	trash_list: koreanWords("휴지통", "을", "확인"),
	trash_get: koreanWords("휴지통 항목", "을", "확인"),
	trash_move: koreanMove("항목", "을", "휴지통으로"),
	trash_restore: koreanWords("휴지통에서", "", "복원"),
	trash_delete: koreanWords("휴지통에서", "", "영구 삭제"),
	revisions_list: koreanWords("발행 이력", "을", "확인"),
	revisions_get: koreanWords("발행 이력", "을", "확인"),
	revisions_restore: koreanWords("이전 버전으로", "", "복원"),
	revisions_delete: koreanWords("발행 이력", "을", "삭제"),
	schema_get: koreanWords("컬렉션 구성", "을", "확인"),
	schema_update: koreanWords("컬렉션 구성", "을", "변경"),
	config_get: koreanWords("사이트 설정", "을", "확인"),
	config_update: koreanWords("사이트 설정", "을", "변경"),
	keys_list: koreanWords("API 키 목록", "을", "확인"),
	keys_delete: koreanWords("API 키", "를", "삭제"),
	data_export: koreanWords("데이터 내보내기", "를", "실행"),
	data_import: koreanWords("데이터 가져오기", "를", "실행"),
};

const CHECK = ["check", "checking", "checked"] as const;
const CREATE = ["create", "creating", "created"] as const;
const UPDATE = ["update", "updating", "updated"] as const;
const DELETE = ["delete", "deleting", "deleted"] as const;
const RESTORE = ["restore", "restoring", "restored"] as const;

export const EN_TOOL_WORDS: Record<string, ToolWords> = {
	entries_list: englishWords(CHECK, "the entries"),
	entries_get: englishWords(CHECK, "the entry"),
	entries_create: englishWords(CREATE, "a new entry"),
	entries_update: englishWords(UPDATE, "the entry"),
	entries_move: englishWords(["move", "moving", "moved"], "the entries"),
	entries_publish: englishWords(["publish", "publishing", "published"], "the entry"),
	entries_unpublish: englishWords(["unpublish", "unpublishing", "unpublished"], "the entry"),
	entries_duplicate: englishWords(["duplicate", "duplicating", "duplicated"], "the entry"),
	entries_replaceReferences: englishWords(["replace", "replacing", "replaced"], "the linked entry"),
	entries_addLocale: englishWords(["add", "adding", "added"], "a translation"),
	entries_removeLocale: englishWords(DELETE, "the translation"),
	entries_setSourceLocale: englishWords(["change", "changing", "changed"], "the source language"),
	translationStatus_get: englishWords(CHECK, "the translation status"),
	translationStatus_list: englishWords(CHECK, "the translation status"),
	translationStatus_update: englishWords(UPDATE, "the translation status"),
	templates_list: englishWords(CHECK, "the templates"),
	templates_get: englishWords(CHECK, "the template"),
	templates_create: englishWords(CREATE, "a new template"),
	templates_update: englishWords(UPDATE, "the template"),
	templates_delete: englishWords(DELETE, "the template"),
	folders_list: englishWords(CHECK, "the folders"),
	folders_create: englishWords(CREATE, "a new folder"),
	folders_update: englishWords(UPDATE, "the folder"),
	media_list: englishWords(CHECK, "the files"),
	media_get: englishWords(CHECK, "the file"),
	media_create: englishWords(["register", "registering", "registered"], "a new file"),
	media_update: englishWords(UPDATE, "the file details"),
	trash_list: englishWords(CHECK, "the trash"),
	trash_get: englishWords(CHECK, "the trashed item"),
	trash_move: englishWords(["move", "moving", "moved"], "to trash"),
	trash_restore: englishWords(RESTORE, "from trash"),
	trash_delete: englishWords(["delete", "deleting", "deleted"], "permanently"),
	revisions_list: englishWords(CHECK, "the publish history"),
	revisions_get: englishWords(CHECK, "the publish history"),
	revisions_restore: englishWords(RESTORE, "the earlier version"),
	revisions_delete: englishWords(DELETE, "the revision"),
	schema_get: englishWords(CHECK, "the collections"),
	schema_update: englishWords(UPDATE, "the collections"),
	config_get: englishWords(CHECK, "the site settings"),
	config_update: englishWords(UPDATE, "the site settings"),
	keys_list: englishWords(CHECK, "the API keys"),
	keys_delete: englishWords(DELETE, "the API key"),
	data_export: englishWords(["export", "exporting", "exported"], "the data"),
	data_import: englishWords(["import", "importing", "imported"], "the data"),
};
