import type { QueryClient } from "@tanstack/react-query";
import type { Collection, Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { trashQueries } from "../../../entities/trash/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import type { EditorDraft } from "../model/editor-model.ts";
import {
	afterSave,
	conflictKind,
	edited,
	finished,
	losesWork,
	openSession,
	queued,
	type SaveReason,
	type SessionNotice,
	type SessionState,
	saveRequest,
	saveStep,
	sendEnded,
	sendStarted,
	slugRejected,
	staleConflict,
	type TaskKind,
	uploadEnded,
	uploadStarted,
} from "../model/editor-session.ts";
import { type SessionCore, type SessionTasks, sessionTasks, singleEntry } from "./editor-session-tasks.ts";

// 글 하나를 여는 동안 사는 편집 세션의 실행기. 그 글의 서버 쓰기는 모두 줄 하나에 서서 차례로 나간다.
// React를 쓰지 않는다. 화면은 `use-editor-session.ts`가 붙인다.

/** 세션이 스스로 부르는 화면 쪽 처리기. `entryCreated`와 `ended` 말고는 붙어 있을 때만 부른다. */
export interface SessionHandlers {
	/** 새 글이 첫 저장으로 글이 되었다. */
	created: (entry: Entry) => void;
	/** 새 글이 서버에 만들어졌다. 화면을 떠난 뒤에 답이 와도 부른다. */
	entryCreated?: (entry: Entry) => void;
	/** 화면을 떠났고 줄에 선 쓰기도 모두 끝났다. 이 뒤로는 `entryCreated`를 부르지 않는다. */
	ended?: () => void;
	/** 글 설정 패널을 열어 안내한다(주소 중복, 빠진 칸). */
	openSettings: () => void;
	/** 알림. 말을 만들 때 쓰도록 그때의 상태를 함께 준다. */
	notice: (notice: SessionNotice, state: SessionState) => void;
}

export interface EditorSessionInput {
	client: AdminClient;
	queryClient: QueryClient;
	collectionKey: string;
	collection: Collection;
	hasBody: boolean;
	entry: Entry;
	autosaveDelayMs: number;
	/** 렌더마다 새 콜백이 오므로 묶음을 받아 그때의 것을 부른다. */
	handlers: { current: SessionHandlers };
}

export interface EditorSession extends SessionTasks {
	getState: () => SessionState;
	subscribe: (listener: () => void) => () => void;
	/** 화면에 붙인다. 떼었다 다시 붙여도(StrictMode) 살아난다. */
	attach: () => void;
	/** 화면이 사라졌다. 자동 저장을 멈추고, 이미 누른 쓰기는 서버에서 끝까지 하되 화면에 돌려주지 않는다. */
	detach: () => void;
	/** 사용자가 `나가기`를 골랐다. 다시 고치기 전까지는 잃을 것이 없다. */
	discard: () => void;
	/** `나가기`를 골랐지만 떠나지 못했다(갈 곳을 만들지 못함). 버린 것을 되돌리고 자동 저장을 다시 건다. */
	keep: () => void;
	/** `나가기`로 버렸는가. 버린 글은 이미 줄에 서 있던 일도 저장하지 않는다. */
	isDiscarded: () => boolean;
	/** 지금 나가면 잃는 것이 있는가. 떠났거나 버린 세션이면 거짓. */
	losesWork: () => boolean;
	edit: (update: (draft: EditorDraft) => EditorDraft) => void;
	/** `저장` 단추. */
	save: () => Promise<Entry | null>;
	/** 발행본 보기에 들어가면 자동 저장을 멈추고, 초안으로 돌아오면 다시 건다. */
	pauseAutosave: () => void;
	resumeAutosave: () => void;
	uploadTracker: { started: (id: string) => void; ended: (id: string) => void };
}

export function createEditorSession(input: EditorSessionInput): EditorSession {
	const { client, queryClient, collectionKey, collection, hasBody, autosaveDelayMs, handlers } = input;
	let state = openSession(input.entry, hasBody);
	const listeners = new Set<() => void>();
	let attached = false;
	let discarded = false;
	let paused = false;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let line: Promise<unknown> = Promise.resolve();
	let waitingSave: { promise: Promise<Entry | null>; reason: SaveReason } | null = null;

	const emit = () => {
		if (attached) for (const listener of listeners) listener();
	};
	const update = (change: (s: SessionState) => SessionState) => {
		state = change(state);
		emit();
	};
	const notify = (notice: SessionNotice) => {
		if (attached) handlers.current.notice(notice, state);
	};
	const openSettings = () => {
		if (attached) handlers.current.openSettings();
	};
	const invalidate = () => void queryClient.invalidateQueries({ queryKey: entryQueries.all });
	const invalidateTrash = () => void queryClient.invalidateQueries({ queryKey: trashQueries.all });
	const forgetLocale = (id: string, locale: string) =>
		queryClient.removeQueries({ queryKey: entryQueries.detail(client, id, locale).queryKey, exact: true });
	const clearTimer = () => {
		if (timer !== null) clearTimeout(timer);
		timer = null;
	};
	const schedule = () => {
		clearTimer();
		if (!attached || discarded || paused || saveStep(state, "auto") !== "send") return;
		timer = setTimeout(() => {
			timer = null;
			void save("auto");
		}, autosaveDelayMs);
	};

	function inLine<T>(kind: TaskKind, run: () => Promise<T>): Promise<T> {
		update((s) => queued(s, kind));
		const done = line.then(run).finally(() => update((s) => finished(s, kind)));
		line = done.catch(() => undefined);
		return done;
	}

	function enqueue<T>(kind: TaskKind, run: () => Promise<T>): Promise<T | null> {
		return inLine(kind, run).then(
			(value) => (attached ? value : null),
			(error: unknown) => {
				notify({ kind: "error", error });
				return null;
			},
		);
	}

	/** 저장이 슬러그 중복으로 거절되었다. */
	function slugTaken(): null {
		update(slugRejected);
		notify({ kind: "slugTaken" });
		openSettings();
		return null;
	}

	/** `CONFLICT`면 다시 읽어 주소 중복과 동시 수정을 가른다(AC 공통 계약). */
	async function rejected(error: unknown, expected: string | null): Promise<null> {
		if (!(error instanceof AdminClientError) || error.code !== "CONFLICT") {
			notify({ kind: "error", error });
			return null;
		}
		if (expected === null) return slugTaken();
		const { id, locale } = state.entry;
		const latest = await client.entries.get({ id, locale, draft: true }).catch(() => null);
		if (latest === null) {
			notify({ kind: "error", error });
			return null;
		}
		if (conflictKind(expected, latest) === "slug") return slugTaken();
		update((s) => staleConflict(s, latest, collection, hasBody));
		return null;
	}

	async function sendSave(expected?: string): Promise<Entry | null> {
		const sent = state.draft;
		const request = saveRequest(state, collectionKey, hasBody, expected);
		update(sendStarted);
		try {
			const entry =
				"create" in request
					? await client.entries.create(request.create)
					: singleEntry(await client.entries.update(request.update), state.entry);
			update((s) => afterSave(s, sent, entry));
			invalidate();
			if ("create" in request) {
				handlers.current.entryCreated?.(entry);
				if (attached) handlers.current.created(entry);
			}
			return entry;
		} catch (error) {
			return await rejected(error, "update" in request ? (expected ?? state.entry.updated_at) : null);
		} finally {
			update(sendEnded);
		}
	}

	async function ensureSaved(): Promise<Entry | null> {
		const step = saveStep(state, "action");
		// 줄에 선 발행 · 복제 · 미리보기도 버린 글을 저장하지 않는다. 저장할 것이 없으면 그대로 이어 간다.
		if (discarded && step === "send") return null;
		return step === "send" ? sendSave() : step === "clean" ? state.entry : null;
	}

	/** 기다리는 저장은 하나로 합친다. 차례가 오면 그때의 상태로 보낼지 정한다. */
	function save(reason: "auto" | "button"): Promise<Entry | null> {
		clearTimer();
		if (waitingSave) {
			if (reason === "button") waitingSave.reason = "button";
			return waitingSave.promise;
		}
		const waiting = { reason: reason as SaveReason, promise: Promise.resolve<Entry | null>(null) };
		waiting.promise = enqueue("save", async () => {
			waitingSave = null;
			// 버린 글은 어떤 까닭으로도 저장하지 않고, 사용자가 누르지 않은 자동 저장은 떠난 세션에서도 보내지 않는다.
			if (discarded || (waiting.reason === "auto" && !attached)) return null;
			const step = saveStep(state, waiting.reason);
			return step === "send" ? sendSave() : step === "clean" ? state.entry : null;
		});
		waitingSave = waiting;
		return waiting.promise;
	}

	function discard() {
		clearTimer();
		discarded = true;
	}

	const core: SessionCore = {
		client,
		collection,
		hasBody,
		state: () => state,
		update,
		notify,
		openSettings,
		invalidate,
		invalidateTrash,
		forgetLocale,
		inLine,
		enqueue,
		ensureSaved,
		sendSave,
		clearTimer,
		schedule,
		discard,
	};

	return {
		...sessionTasks(core),
		getState: () => state,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		attach: () => {
			attached = true;
			emit();
			schedule();
		},
		detach: () => {
			attached = false;
			clearTimer();
			// 떼었다 바로 다시 붙이면(StrictMode) 끝난 것이 아니다.
			void line.then(() => {
				if (!attached) handlers.current.ended?.();
			});
		},
		discard,
		keep: () => {
			discarded = false;
			schedule();
		},
		isDiscarded: () => discarded,
		losesWork: () => attached && !discarded && losesWork(state),
		edit: (change) => {
			discarded = false;
			update((s) => edited(s, change));
			schedule();
		},
		save: () => save("button"),
		pauseAutosave: () => {
			paused = true;
			clearTimer();
		},
		resumeAutosave: () => {
			paused = false;
			schedule();
		},
		uploadTracker: {
			started: (id) => update((s) => uploadStarted(s, id)),
			ended: (id) => update((s) => uploadEnded(s, id)),
		},
	};
}
