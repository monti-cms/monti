import type { QueryKey } from "@tanstack/react-query";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { trashQueries } from "../../../entities/trash/api/queries.ts";
import { isEntryResponse } from "../../../shared/api/entry-response.ts";
import {
	edited,
	entryChanged,
	finished,
	losesWork,
	openSession,
	queued,
	type SaveReason,
	type SessionNotice,
	type SessionState,
	saveStep,
	type TaskKind,
	uploadEnded,
	uploadStarted,
} from "../model/editor-session.ts";
import { createPublicationLineage } from "./editor-publication-lineage.ts";
import type { SessionCore } from "./editor-session-core.ts";
import { createSessionSave, RECOVERY_DELAYS } from "./editor-session-save.ts";
import { sessionTasks } from "./editor-session-tasks.ts";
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
	let recoveryEpoch = 0;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let line: Promise<unknown> = Promise.resolve();
	let reads = 0;
	const lineage = createPublicationLineage();
	let waitingSave: { promise: Promise<Entry | null>; reason: SaveReason } | null = null;

	const emit = () => {
		if (attached) for (const listener of listeners) listener();
	};
	const update = (change: (s: SessionState) => SessionState, ownSave = false) => {
		const next = change(state);
		lineage.changed(state, next, ownSave);
		state = next;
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
	// 멈춘 세션이 바로 재개돼도 멈추기 전에 시작한 자동 확인은 쓰기 근거가 되지 않는다.
	const stopRecovery = () => {
		recoveryEpoch += 1;
		clearTimer();
	};
	const canRecover = () => attached && !discarded && !paused;
	const recoveryReady = () =>
		canRecover() && saveStep(state, "recovery") === "recover" && !waitingSave && !state.tasks.includes("save");
	const schedule = () => {
		if (!canRecover()) return clearTimer();
		if (state.unconfirmed) {
			const { recovery } = state.unconfirmed;
			if (saveStep(state, "recovery") !== "recover" || recovery.kind !== "active") return clearTimer();
			// 복구 중 추가 입력은 이미 기다리는 시점이나 확인 간격을 바꾸지 않는다.
			if (timer !== null || !recoveryReady()) return;
			const delay = RECOVERY_DELAYS[recovery.step];
			timer = setTimeout(() => {
				timer = null;
				void save("recovery");
			}, delay);
			return;
		}
		clearTimer();
		if (saveStep(state, "auto") !== "send") return;
		timer = setTimeout(() => {
			timer = null;
			void save("auto");
		}, autosaveDelayMs);
	};
	/** 연결이 돌아왔을 때 다음 확인을 앞당긴다. 이미 진행 중인 확인·쓰기는 그대로 맡긴다. */
	function onOnline() {
		if (recoveryReady()) void save("recovery");
	}

	/** 직접 작업의 응답과 다시 읽은 작업본은 같은 상태 전이를 쓴다. */
	function applyServerEntry(entry: Entry) {
		const next = entryChanged(state, entry, collection, hasBody);
		if (next === state) return;
		update(() => next);
		schedule();
	}

	/** 발행 직전에 시작한 읽기 및 이미 전달 예약된 응답을 무효로 만든다. 해당 실제 언어의 캐시만 갱신한다. */
	async function syncPublicationQueries() {
		const entry = state.conflict?.latestEntry ?? state.entry;
		const prefix = [...entryQueries.all, "detail", entry.id];
		const matches = (queryKey: QueryKey) =>
			queryKey[3] === entry.locale || (queryKey.length === 3 && entry.source_locale === entry.locale);
		await queryClient.cancelQueries({ queryKey: prefix, predicate: (query) => matches(query.queryKey) });
		for (const [key] of queryClient.getQueriesData<Entry>({ queryKey: prefix })) {
			if (matches(key)) queryClient.setQueryData(key, entry);
		}
	}

	/** 화면이 가져온 데이터가 실제 현재 query snapshot일 때만 적용한다. 쓰기 줄을 기다린 뒤에도 다시 확인한다. */
	function receive(entry: Entry, key: QueryKey) {
		const current = () => queryClient.getQueryData(key) === entry;
		if (!current()) return;
		const read = ++reads;
		const reviewed = state.unconfirmed;
		const apply = () => {
			if (read !== reads || !current() || !attached || discarded) return;
			// 응답 불명 중 시작하거나 전달된 일반 조회도 불완전한 사본을 비교에 넣을 수 없다.
			const pending = state.unconfirmed ?? reviewed;
			if (
				pending &&
				!isEntryResponse(entry, {
					id: pending.id,
					locale: pending.locale,
					collection: collectionKey,
					bodyRequired: pending.bodyKnown,
				})
			)
				return;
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

	const { sendSave, confirmSave } = createSessionSave({
		client,
		collection,
		collectionKey,
		hasBody,
		state: () => state,
		clearTimer,
		notify,
		openSettings,
		invalidate,
		update,
		handlers,
		resetLineage: lineage.reset,
		isAttached: () => attached,
		isDiscarded: () => discarded,
		canRecover,
		recoveryEpoch: () => recoveryEpoch,
	});

	const canEnsureSaved = () => {
		const step = saveStep(state, "action");
		return step === "clean" || ((step === "send" || step === "recover") && !discarded);
	};

	async function ensureSaved(): Promise<Entry | null> {
		// 줄에 선 발행 · 복제 · 미리보기도 버린 글을 저장하지 않는다. 저장할 것이 없으면 그대로 이어 간다.
		if (!canEnsureSaved()) return null;
		const step = saveStep(state, "action");
		try {
			if (step === "recover") return await confirmSave("action");
			return step === "send" ? await sendSave(undefined, "action") : state.entry;
		} finally {
			if (step === "recover" || state.unconfirmed) schedule();
		}
	}

	/** 기다리는 저장은 하나로 합친다. 차례가 오면 그때의 상태로 보낼지 정한다. */
	function save(reason: "auto" | "recovery" | "button"): Promise<Entry | null> {
		clearTimer();
		if (waitingSave) {
			if (reason === "button" || (reason === "recovery" && waitingSave.reason === "auto")) waitingSave.reason = reason;
			return waitingSave.promise;
		}
		const waiting = { reason: reason as SaveReason, promise: Promise.resolve<Entry | null>(null) };
		let confirming = false;
		waiting.promise = enqueue("save", async () => {
			waitingSave = null;
			// 버린 글은 어떤 까닭으로도 저장하지 않고, 사용자가 누르지 않은 자동 저장은 떠난 세션에서도 보내지 않는다.
			if (discarded || (waiting.reason !== "button" && !attached)) return null;
			const step = saveStep(state, waiting.reason);
			if (step === "recover") {
				confirming = true;
				return confirmSave(waiting.reason);
			}
			return step === "send" ? sendSave(undefined, waiting.reason) : step === "clean" ? state.entry : null;
		}).finally(() => {
			if (state.unconfirmed || confirming) schedule();
		});
		waitingSave = waiting;
		return waiting.promise;
	}

	function discard() {
		stopRecovery();
		discarded = true;
	}

	const core: SessionCore = {
		client,
		collection,
		hasBody,
		state: () => state,
		update,
		applyServerEntry,
		syncPublicationQueries,
		notify,
		openSettings,
		invalidate,
		invalidateTrash,
		forgetLocale,
		inLine,
		enqueue,
		canEnsureSaved,
		ensureSaved,
		reviewPublication: () => lineage.capture(state.entry),
		advanceReviewedDraft: (review) => lineage.advance(review, state.entry),
		capturePublicationDeselect: (id) => (attached ? handlers.current.capturePublicationDeselect?.(id) : undefined),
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
			if (!attached) globalThis.addEventListener?.("online", onOnline);
			attached = true;
			emit();
			schedule();
		},
		detach: () => {
			attached = false;
			globalThis.removeEventListener?.("online", onOnline);
			stopRecovery();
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
			stopRecovery();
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
