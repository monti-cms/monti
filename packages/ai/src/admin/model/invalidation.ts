const TRASHED = ["trash", "entries", "folders", "media"] as const;

/** 도구 이름의 리소스 말고 다른 리소스의 화면도 바뀌는 쓰기 도구. */
const SCOPES: Record<string, readonly string[]> = {
	entries_publish: ["entries", "revisions"],
	trash_move: TRASHED,
	trash_restore: TRASHED,
	trash_delete: [...TRASHED, "revisions"],
	revisions_restore: ["revisions", "entries"],
	data_import: ["entries", "folders", "media", "templates", "revisions"],
};

/** 완료된 쓰기 도구가 바꾼 CMS 리소스의 쿼리 범위. 따로 정하지 않은 도구는 이름 앞의 리소스 하나다(`custom_sync` → `custom`). */
export function invalidationScopesForTool(name: string): string[] {
	return Object.hasOwn(SCOPES, name) ? [...SCOPES[name]] : [name.split("_")[0]];
}
