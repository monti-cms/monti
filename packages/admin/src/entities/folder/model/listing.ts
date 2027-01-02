import type { Folder } from "../../../data/types.ts";

// 목록 · 미디어가 같이 쓰는 화면 상태 판정. 두 화면은 이 판정대로 그린다.

/** 주소의 폴더가 지금 어디에 있는지. `unknown`이면 아직 모르므로 판단하지 않는다. */
export type FolderPlace = "root" | "present" | "missing" | "unknown";

/** 주소의 폴더 판정. 폴더 목록을 아직 모르거나, 캐시에 없는 폴더의 재조회가 완료되지 않았거나 실패했으면 낡은 캐시로 없다고 보지 않는다. */
export function folderPlace(
	folderId: string | null,
	folders: readonly Folder[] | undefined,
	unconfirmed: boolean,
): FolderPlace {
	if (folderId === null) return "root";
	if (!folders) return "unknown";
	if (folders.some((folder) => folder.id === folderId)) return "present";
	return unconfirmed ? "unknown" : "missing";
}

/** 지금 보일 화면: 불러오는 중 · 오류 · 첫 빈 화면 · 빈 하위 폴더 · 결과 없음 · 항목. */
export type ListingView = "loading" | "error" | "empty" | "emptyFolder" | "noMatch" | "items";

export interface ListingState {
	loading: boolean;
	failed: boolean;
	/** 없는 폴더를 바로잡는 중이거나, 주소의 폴더가 있는지 아직 모른다. */
	correcting: boolean;
	/** 조회를 바꾸는 동안 앞 결과를 보이고 있다. */
	transitioning: boolean;
	filtering: boolean;
	inFolder: boolean;
	itemCount: number;
	total: number;
	childFolderCount: number;
}

export function listingView(state: ListingState): ListingView {
	if (state.failed) return "error";
	if (state.loading || state.correcting) return "loading";
	if (state.filtering) return state.itemCount === 0 ? "noMatch" : "items";
	if (state.transitioning || state.itemCount > 0 || state.total > 0 || state.childFolderCount > 0) return "items";
	return state.inFolder ? "emptyFolder" : "empty";
}

/** 이어 붙인 묶음에서 같은 id는 처음 나온 것만 남긴다. 읽는 사이에 글이 늘거나 자리가 밀리면 다음 묶음에 같은 것이 또 온다. */
export function dedupeById<T extends { id: string }>(items: readonly T[]): T[] {
	const seen = new Set<string>();
	return items.filter(({ id }) => !seen.has(id) && seen.add(id));
}

/** 다음 묶음이 시작할 자리(지금까지 읽은 수). 다 읽었거나 빈 묶음이 왔으면 더 읽을 것이 없다. */
export function nextOffset(batches: readonly { items: readonly unknown[]; total: number }[]): number | undefined {
	const last = batches.at(-1);
	const loaded = batches.reduce((sum, batch) => sum + batch.items.length, 0);
	return last && last.items.length > 0 && loaded < last.total ? loaded : undefined;
}

/** 다음 묶음을 못 불러온 일. 어느 목록에서 몇 묶음까지 읽은 뒤였는지 함께 적는다. */
export interface MoreFailure {
	scope: string;
	pages: number;
	error: unknown;
}

export interface BatchesNow {
	/** 지금 목록의 조회 조건. */
	scope: string;
	/** 읽은 묶음 수. 아직 하나도 없으면 `undefined`다. */
	pages: number | undefined;
	hasMore: boolean;
	/** 지금 남아 있는 조회 오류. 없으면 `null`이다. */
	error: unknown;
	/** 그 오류가 다음 묶음을 부르다 난 것인지. 목록을 다시 읽기 시작하면 오류가 남아 있어도 거짓이 된다. */
	nextFailed: boolean;
}

/**
 * 다음 묶음의 실패가 아직 풀리지 않았으면 그것을, 풀렸으면 `null`을 돌려준다. 조회는 앞 묶음만 다시 읽어도 오류를 지우므로 따로 기억한다.
 * 다음 묶음이 왔거나, 더 없거나, 목록이 바뀌었거나, 목록 자체를 다시 읽지 못했으면 풀린 것이다.
 */
export function moreFailure(held: MoreFailure | null, now: BatchesNow): MoreFailure | null {
	const { scope, pages, hasMore, error, nextFailed } = now;
	if (pages === undefined || !hasMore) return null;
	if (nextFailed) return { scope, pages, error };
	if (held === null || held.scope !== scope || held.pages !== pages) return null;
	return error === null || error === held.error ? held : null;
}
