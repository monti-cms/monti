import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { trashQueries } from "../../../entities/trash/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import type { PublicationReview } from "../../../shared/api/publication-review.ts";
import {
	afterSave,
	conflictKind,
	edited,
	entryChanged,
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
import type { SessionCore } from "./editor-session-core.ts";
import { sessionTasks, singleEntry } from "./editor-session-tasks.ts";
import type { EditorSession, EditorSessionInput } from "./editor-session-types.ts";

export type { EditorSession, EditorSessionInput, SessionHandlers } from "./editor-session-types.ts";

// 글 하나를 여는 동안 사는 편집 세션의 실행기. 그 글의 서버 쓰기는 모두 줄 하나에 서서 차례로 나간다.
// React를 쓰지 않는다. 화면은 `use-editor-session.ts`가 붙인다.

export function createEditorSession(input: EditorSessionInput): EditorSession {
	const { client, queryClient, collectionKey, collection, hasBody, autosaveDelayMs, handlers } = input;
	let state = openSession(input.entry, hasBody);
	const listeners = new Set<() => void>();
	let attached = false;
	let discarded = false;
	let paused = false;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let line: Promise<unknown> = Promise.resolve();
	let reads = 0;
	let lastLocalSave: { from: Pick<Entry, "id" | "locale" | "updated_at">; to: Entry } | null = null;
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

	/** 직접 작업의 응답과 다시 읽은 작업본은 같은 상태 전이를 쓴다. */
	function applyServerEntry(entry: Entry) {
		const next = entryChanged(state, entry, collection, hasBody);
		if (next === state) return;
		update(() => next);
		schedule();
	}

	/** 다시 읽는 동안 앞선 쓰기가 남아 있으면 차례를 기다린다. 쓰기보다 앞선 조회가 같은 시각의 새 발행 상태를 덮지 않게 한다. */
	function receive(entry: Entry) {
		const read = ++reads;
		const before = state.entry;
		const apply = () => {
			if (read !== reads || !attached || discarded) return;
			if (state.entry !== before && Date.parse(entry.updated_at) <= Date.parse(state.entry.updated_at)) return;
			applyServerEntry(entry);
		};
		if (state.tasks.length > 0) void line.then(apply);
		else apply();
	}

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
		const from = state.entry;
		const request = saveRequest(state, collectionKey, hasBody, expected);
		update(sendStarted);
		try {
			const entry =
				"create" in request
					? await client.entries.create(request.create)
					: singleEntry(await client.entries.update(request.update), state.entry);
			lastLocalSave = { from: { ...from, updated_at: expected ?? from.updated_at }, to: entry };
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

	/** 백그라운드 조회와 내가 먼저 끝낸 저장을 구별한다. */
	function reviewedDraft(review: PublicationReview): boolean {
		const same = (entry: Pick<Entry, "id" | "locale" | "updated_at">) =>
			entry.id === review.id &&
			entry.locale === review.locale &&
			Date.parse(entry.updated_at) === Date.parse(review.expected_updated_at);
		if (same(state.entry)) return true;
		return (
			lastLocalSave !== null &&
			same(lastLocalSave.from) &&
			lastLocalSave.to.id === state.entry.id &&
			lastLocalSave.to.locale === state.entry.locale &&
			lastLocalSave.to.updated_at === state.entry.updated_at
		);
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
		applyServerEntry,
		notify,
		openSettings,
		invalidate,
		invalidateTrash,
		forgetLocale,
		inLine,
		enqueue,
		ensureSaved,
		reviewedDraft,
		sendSave,
		clearTimer,
		schedule,
		discard,
	};

	return {
		...sessionTasks(core),
		getState: () => state,
		receive,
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
