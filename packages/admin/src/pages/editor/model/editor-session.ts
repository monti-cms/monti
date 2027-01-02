import type { Collection, Entry, In } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { canonicalEqual } from "../../../shared/lib/canonical-equal.ts";
import { type ConflictDiff, diffConflict, draftFromEntry, type EditorDraft, isDraftDirty } from "./editor-model.ts";

// 글 하나를 여는 동안의 편집 세션: 상태의 모양과 전이. 서버를 부르는 실행기는 `ui/editor-session.ts`다.

/** 세션의 줄에 서는 서버 쓰기. */
export type TaskKind =
	| "save"
	| "publish"
	| "unpublish"
	| "revert"
	| "duplicate"
	| "trash"
	| "preview"
	| "setSourceLocale"
	| "replaceEntry"
	| "removeLocale";

/** 동시 수정 충돌: 다시 읽은 최신본과 내 수정본의 비교. */
export interface ConflictState {
	latestEntry: Entry;
	diff: ConflictDiff;
}

type NoticeKind =
	| "published"
	| "publishedRefreshFailed"
	| "unpublished"
	| "reverted"
	| "duplicated"
	| "resolved"
	| "slugTaken"
	| "missing"
	| "uploadWait"
	| "error";

/**
 * 세션이 화면에 알리는 일. 상태에 두지 않고 붙어 있는 화면의 처리기로 바로 보낸다.
 * 알림은 글을 바꿔도 남아야 하므로(복제한 뒤 복제본을 열어도 `복제했어요`가 보인다) 세션 바깥의 화면이 든다.
 */
export interface SessionNotice {
	kind: NoticeKind;
	error?: unknown;
	/** `missing`일 때 빠진 칸. */
	keys?: readonly string[];
}

export interface SessionState {
	/** 서버가 마지막으로 돌려준 글. 새 글은 id가 `"new"`다. 발행 상태와 `expected_updated_at`이 여기서 나온다. */
	entry: Entry;
	/** 서버가 받아들인 초안. 응답에서 다시 만들지 않고 보낸 초안을 그대로 둔다(서버가 날짜 모양을 바꿔 돌려줘도 고친 것으로 보지 않게). */
	saved: EditorDraft;
	draft: EditorDraft;
	/** 마지막으로 보낸 초안. 지금 초안이 이것과 같은 객체면 자동 저장은 다시 보내지 않는다(실패 뒤 무한 재시도 막기). */
	attempted: EditorDraft | null;
	/** 줄에 선 일. 맨 앞이 진행 중이다. */
	tasks: readonly TaskKind[];
	/** 저장 요청이 나가 있다(발행 안의 저장 포함). `저장 중` 표시가 이것을 본다. */
	sending: boolean;
	/** 본문에 올리는 중인 파일 id. */
	uploads: ReadonlySet<string>;
	conflict: ConflictState | null;
	/** 발행은 끝났지만 최신 작업본 조회가 실패해 다시 읽어야 한다. */
	refreshNeeded: boolean;
	slugTaken: boolean;
	missing: readonly string[];
	/** 초안을 서버 값으로 통째로 바꾼 횟수. 본문 편집기의 `key`다. */
	docVersion: number;
}

export function openSession(entry: Entry, hasBody: boolean): SessionState {
	const saved = draftFromEntry(entry, hasBody);
	return {
		entry,
		saved,
		draft: structuredClone(saved),
		attempted: null,
		tasks: [],
		sending: false,
		uploads: new Set(),
		conflict: null,
		refreshNeeded: false,
		slugTaken: false,
		missing: [],
		docVersion: 0,
	};
}

export const isNewEntry = (s: SessionState) => s.entry.id === NEW_ENTRY;
export const isDirty = (s: SessionState) => isDraftDirty(s.saved, s.draft);
/** 줄에 저장이 아닌 일이 있다. 그동안 다른 작업을 받지 않는다. */
export const isBusy = (s: SessionState) => s.tasks.some((kind) => kind !== "save");
/** 지금 나가면 잃는 것이 있다: 저장하지 않은 글이나 올리는 중인 파일. */
export const losesWork = (s: SessionState) => isDirty(s) || s.uploads.size > 0;

export function saveStatus(s: SessionState): "saving" | "unsaved" | "saved" | "refresh" {
	if (s.sending) return "saving";
	if (s.refreshNeeded) return "refresh";
	return isDirty(s) ? "unsaved" : "saved";
}

/** 초안을 고친다. 고치면 주소 중복과 빠진 칸 표시는 지운다. */
export function edited(s: SessionState, update: (draft: EditorDraft) => EditorDraft): SessionState {
	return { ...s, draft: update(s.draft), slugTaken: false, missing: [] };
}

export type SaveReason = "auto" | "button" | "action";

/**
 * 저장할지: 보낼 것이 없으면 `clean`, 보내면 안 되면 `blocked`(충돌 창이 열려 있다).
 * 자동 저장은 실패한 같은 초안을 다시 보내지 않고, `저장` 단추와 작업 앞의 저장은 새 글이거나 고쳤으면 보낸다.
 */
export function saveStep(s: SessionState, reason: SaveReason): "clean" | "send" | "blocked" {
	if (s.refreshNeeded || (reason !== "button" && s.conflict !== null)) return "blocked";
	if (reason === "auto") return isDirty(s) && s.draft !== s.attempted ? "send" : "clean";
	return isNewEntry(s) || isDirty(s) ? "send" : "clean";
}

export type SaveRequest = { create: In<"entries", "create"> } | { update: In<"entries", "update"> };

/** 지금 초안을 보낼 입력. 새 글은 만들고, 있는 글은 `expected`(없으면 마지막 응답의 `updated_at`)로 고친다. */
export function saveRequest(s: SessionState, collectionKey: string, hasBody: boolean, expected?: string): SaveRequest {
	const { entry, draft } = s;
	const body = hasBody ? { body: draft.body } : {};
	if (isNewEntry(s)) {
		return {
			create: {
				collection: collectionKey,
				locale: entry.locale,
				slug: draft.slug,
				folder_id: entry.folder_id,
				fields: draft.fields,
				...body,
			},
		};
	}
	const expected_updated_at = expected ?? entry.updated_at;
	return {
		update: {
			id: entry.id,
			locale: entry.locale,
			slug: draft.slug,
			fields: draft.fields,
			...body,
			expected_updated_at,
		},
	};
}

/** 저장 요청을 보냈다. */
export const sendStarted = (s: SessionState): SessionState => ({ ...s, sending: true, attempted: s.draft });
export const sendEnded = (s: SessionState): SessionState => ({ ...s, sending: false });

/** 저장 응답을 받았다. 서버가 받아들인 초안은 보낸 초안이다. */
export function afterSave(s: SessionState, sent: EditorDraft, entry: Entry): SessionState {
	return { ...s, entry, saved: sent, refreshNeeded: false, slugTaken: false };
}

/** `CONFLICT` 뒤 다시 읽은 작업본의 `updated_at`이 보낸 값과 같으면 주소 중복, 다르면 동시 수정이다. */
export function conflictKind(expected: string, latest: Entry): "slug" | "stale" {
	return Date.parse(latest.updated_at) === Date.parse(expected) ? "slug" : "stale";
}

export function staleConflict(s: SessionState, latest: Entry, collection: Collection, hasBody: boolean): SessionState {
	return {
		...s,
		conflict: { latestEntry: latest, diff: diffConflict(s.draft, draftFromEntry(latest, hasBody), collection) },
	};
}

export const slugRejected = (s: SessionState): SessionState => ({ ...s, slugTaken: true });

/** 최신본 불러오기 · 발행본으로 되돌리기 · 플러그인의 글 바꾸기: 초안을 그 글로 통째로 바꾸고 충돌 창을 닫는다. */
export function replaced(s: SessionState, entry: Entry, hasBody: boolean): SessionState {
	const saved = draftFromEntry(entry, hasBody);
	return {
		...s,
		entry,
		saved,
		draft: structuredClone(saved),
		attempted: null,
		conflict: null,
		refreshNeeded: false,
		slugTaken: false,
		missing: [],
		docVersion: s.docVersion + 1,
	};
}

/** 발행본은 휴지통 참조 등이 걸러진 읽기용 사본이다. 작업본 조회가 실패하면 확인된 발행 상태만 받고 편집 값과 저장 기준은 그대로 지킨다. */
export function publicationAcknowledged(s: SessionState, published: Entry): SessionState {
	if (published.id !== s.entry.id || published.locale !== s.entry.locale) return s;
	return {
		...s,
		refreshNeeded: true,
		entry: {
			...s.entry,
			published_at: published.published_at,
			locales: { ...s.entry.locales, [published.locale]: "published" },
		},
	};
}

/** 서버에서 받은 같은 글의 최신본. 편집 내용이 그대로면 상태만 갱신하고 입력 이력을 유지한다.
 * 내용이 달라졌으면 고치지 않은 글은 최신본으로 바꾸고, 고친 글이나 올리는 중인 파일은 충돌 창으로 지킨다.
 */
export function entryChanged(s: SessionState, entry: Entry, collection: Collection, hasBody: boolean): SessionState {
	if (entry.id !== s.entry.id || entry.locale !== s.entry.locale) return s;
	const known = s.conflict?.latestEntry ?? s.entry;
	if (Date.parse(entry.updated_at) < Date.parse(known.updated_at)) return s;
	const ready = s.refreshNeeded ? { ...s, refreshNeeded: false } : s;
	if (canonicalEqual(entry, known)) return ready;
	if (ready.conflict) return staleConflict(ready, entry, collection, hasBody);
	if (!isDraftDirty(draftFromEntry(ready.entry, hasBody), draftFromEntry(entry, hasBody))) return { ...ready, entry };
	return losesWork(ready) ? staleConflict(ready, entry, collection, hasBody) : replaced(ready, entry, hasBody);
}

export const conflictClosed = (s: SessionState): SessionState => ({ ...s, conflict: null });

export const queued = (s: SessionState, kind: TaskKind): SessionState => ({ ...s, tasks: [...s.tasks, kind] });

export function finished(s: SessionState, kind: TaskKind): SessionState {
	const at = s.tasks.indexOf(kind);
	return at === -1 ? s : { ...s, tasks: s.tasks.filter((_, index) => index !== at) };
}

/** 발행 전에 빠진 칸이 있다. */
export const missingFound = (s: SessionState, keys: readonly string[]): SessionState => ({ ...s, missing: keys });

export function uploadStarted(s: SessionState, id: string): SessionState {
	return s.uploads.has(id) ? s : { ...s, uploads: new Set([...s.uploads, id]) };
}

export function uploadEnded(s: SessionState, id: string): SessionState {
	if (!s.uploads.has(id)) return s;
	const uploads = new Set(s.uploads);
	uploads.delete(id);
	return { ...s, uploads };
}

// 세션 키: 무엇이 글 하나인가.

export interface SessionAddress {
	collection: string;
	id: string;
	locale?: string;
	template?: string;
	folder?: string;
}

/** 주소 하나의 이름. 새 글은 템플릿과 폴더까지, 있는 글은 언어까지 본다. */
function addressKey({ collection, id, locale, template, folder }: SessionAddress): string {
	if (id === NEW_ENTRY) return `${collection}:${id}:${locale ?? ""}:${template ?? ""}:${folder ?? ""}`;
	return `${collection}:${id}:${locale ?? ""}`;
}

export interface SessionKeyState {
	address: SessionAddress;
	key: string;
	/** 새 세션을 연 횟수. 같은 주소로 다시 와도(새 글 단추를 또 누름) 앞 세션과 키가 겹치지 않게 한다. */
	opened: number;
	/** 새 글이 첫 저장으로 받은 글. 주소가 이 글로 옮겨 오면 같은 세션을 잇는다. */
	adopted: { collection: string; id: string; locale: string } | null;
}

export function firstSessionKey(address: SessionAddress): SessionKeyState {
	return { address, key: `0:${addressKey(address)}`, opened: 0, adopted: null };
}

/** 새 글이 만든 그 글로 가는 주소인가. 부르는 쪽이 언어를 빼고 넘겨도 같은 글로 본다. */
const reachesAdopted = (held: SessionKeyState, next: SessionAddress) =>
	held.adopted !== null &&
	next.collection === held.adopted.collection &&
	next.id === held.adopted.id &&
	(next.locale === undefined || next.locale === held.adopted.locale);

/** 주소가 바뀌면 새 세션이다. 새 글이 첫 저장으로 받은 글의 주소로 옮길 때만 같은 세션을 잇는다. */
export function followAddress(held: SessionKeyState, next: SessionAddress): SessionKeyState {
	if (addressKey(next) === addressKey(held.address)) return held;
	if (reachesAdopted(held, next)) return { ...held, address: next, adopted: null };
	const opened = held.opened + 1;
	return { address: next, key: `${opened}:${addressKey(next)}`, opened, adopted: null };
}

/** 새 글이 첫 저장으로 글이 되었다. */
export function adoptEntry(held: SessionKeyState, entry: Entry): SessionKeyState {
	return { ...held, adopted: { collection: entry.collection, id: entry.id, locale: entry.locale } };
}
