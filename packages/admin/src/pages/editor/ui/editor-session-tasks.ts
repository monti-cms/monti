import type { Collection, Entry } from "../../../data/types.ts";
import type { PluginEntryWrite } from "../../../entities/plugin/model/types.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { validateForPublish } from "../model/editor-model.ts";
import {
	conflictClosed,
	isBusy,
	isNewEntry,
	missingFound,
	publicationAcknowledged,
	replaced,
	type SessionNotice,
	type SessionState,
	type TaskKind,
} from "../model/editor-session.ts";

// 편집 세션의 글 작업: 발행 · 발행 취소 · 되돌리기 · 복제 · 휴지통 · 미리보기 · 원문 언어 바꾸기 · 언어 지우기 ·
// 플러그인의 글 바꾸기 · 충돌 선택.
// 모두 세션의 줄에 서고, 차례가 왔을 때 세션의 지금 상태를 읽는다.

/** 작업이 쓰는 세션 안쪽(`editor-session.ts`가 만든다). */
export interface SessionCore {
	client: AdminClient;
	collection: Collection;
	hasBody: boolean;
	state: () => SessionState;
	update: (change: (s: SessionState) => SessionState) => void;
	/** 같은 글의 서버 응답을 편집 상태와 함께 반영한다. */
	applyServerEntry: (entry: Entry) => void;
	notify: (notice: SessionNotice) => void;
	openSettings: () => void;
	invalidate: () => void;
	invalidateTrash: () => void;
	/** 지운 언어의 작업본을 조회 캐시에서 버린다. 다시 열었을 때 지운 글이 보이지 않게 한다. */
	forgetLocale: (id: string, locale: string) => void;
	/** 일 하나를 줄 끝에 세우고 결과와 실패를 그대로 돌려준다. */
	inLine: <T>(kind: TaskKind, run: () => Promise<T>) => Promise<T>;
	/** 일 하나를 줄 끝에 세운다. 떠난 뒤 끝난 일의 결과와 실패는 부른 화면에 돌려주지 않는다(`null`). */
	enqueue: <T>(kind: TaskKind, run: () => Promise<T>) => Promise<T | null>;
	/** 작업 앞의 저장. `null`이면 작업을 거기서 끝낸다(충돌 창이 열려 있거나, 저장이 거절 · 실패했다). */
	ensureSaved: () => Promise<Entry | null>;
	sendSave: (expected?: string) => Promise<Entry | null>;
	clearTimer: () => void;
	/** 보낼 것이 있으면 자동 저장을 다시 건다. 이미 보낸 초안이면 걸지 않는다. */
	schedule: () => void;
	discard: () => void;
}

/** 발행하기 전에 화면이 확인할 것. 거짓이면 발행하지 않는다. */
export interface PublishCheck {
	/** 빠진 칸이 없을 때 발행 전 진단을 위해 기다릴 비동기 준비(예: 번역 상태 조회). */
	prepare?: () => Promise<void>;
	/** 빠진 칸이 없는 상태에서 발행 전과 저장하기 직전에 확인한다. */
	atTurn: () => boolean;
}

/** 응답 모양이 여러 글이면(여러 글 고치기 입력) 지금 글을 그대로 둔다. */
export const singleEntry = (result: Entry | unknown[], fallback: Entry): Entry =>
	Array.isArray(result) ? fallback : result;

export type SessionTasks = ReturnType<typeof sessionTasks>;

export function sessionTasks(core: SessionCore) {
	const { client, collection, hasBody } = core;
	/** 줄에 저장이 아닌 일이 있으면(두 번 누르기) 받지 않는다. 세션 상태는 즉시 바뀌므로 같은 틱의 두 번째 누름도 막힌다. */
	const busy = () => isBusy(core.state());
	const persisted = () => !busy() && !isNewEntry(core.state());

	/** 올리는 중인 파일이 있으면 알리고 `true`를 돌려준다. 발행하거나 다른 글로 가면 그 파일이 글에서 빠진다. */
	function holdForUploads(): boolean {
		const waiting = core.state().uploads.size > 0;
		if (waiting) core.notify({ kind: "uploadWait" });
		return waiting;
	}

	/** 빠진 필수 칸이 없는지. 있으면 알린다. */
	function fieldsReady(): boolean {
		const missing = validateForPublish(collection, core.state().draft);
		if (missing.length === 0) return true;
		core.update((s) => missingFound(s, missing));
		core.openSettings();
		core.notify({ kind: "missing", keys: missing });
		return false;
	}

	/** 지금 발행할 수 있는지. 빠진 칸이 있으면 알린다. */
	const canPublish = () => !busy() && !holdForUploads() && fieldsReady();

	/** `check.prepare`를 기다리는 동안 다시 누른 것은 받지 않는다. */
	let checking = false;
	async function passes(check: PublishCheck): Promise<boolean> {
		if (checking) return false;
		checking = true;
		try {
			await check.prepare?.();
		} finally {
			checking = false;
		}
		// 기다리는 동안 파일을 올리거나 필수 칸을 비웠을 수 있어 확인창을 띄우기 전에 처음부터 다시 본다.
		return canPublish() && check.atTurn();
	}

	/**
	 * 빠진 칸을 검사하고 차례가 오면 저장한 뒤 발행한다. `publishedAt`을 주면 발행 시각을 그때로 바꾼다. `check`는 빠진 칸이 없을 때와
	 * 저장하기 직전에 묻는다.
	 */
	async function publish(publishedAt?: string, check?: PublishCheck): Promise<void> {
		if (!canPublish() || (check && !(await passes(check)))) return;
		await core.enqueue("publish", async () => {
			if (holdForUploads() || !fieldsReady() || (check && !check.atTurn())) return null;
			const ready = await core.ensureSaved();
			if (!ready) return null;
			const at = publishedAt === undefined ? {} : { published_at: publishedAt };
			const published = await client.entries.publish({ id: ready.id, locale: ready.locale, ...at });
			// 발행본 반환값은 편집용 사본이 아니다. 휴지통 참조는 발행본에서 빠지므로 작업본을 다시 읽는다.
			const latest = await client.entries.get({ id: ready.id, locale: ready.locale, draft: true }).catch(() => null);
			if (latest) core.applyServerEntry(latest);
			else {
				core.update((s) => publicationAcknowledged(s, published));
				core.schedule();
			}
			core.invalidate();
			core.notify({ kind: latest ? "published" : "publishedRefreshFailed" });
			return published;
		});
	}

	/** 발행을 취소한다. 화면에 붙어 있을 때 끝났으면 `true`. */
	async function unpublish(): Promise<boolean> {
		if (!persisted()) return false;
		const done = await core.enqueue("unpublish", async () => {
			const { id, locale } = core.state().entry;
			const next = await client.entries.unpublish({ id, locale });
			core.applyServerEntry(next);
			core.invalidate();
			core.notify({ kind: "unpublished" });
			return true;
		});
		return done === true;
	}

	/** 발행본을 읽어 작업본을 덮어쓴다. 화면에 붙어 있을 때 끝났으면 `true`. */
	async function revert(): Promise<boolean> {
		if (!persisted()) return false;
		const done = await core.enqueue("revert", async () => {
			const { id, locale } = core.state().entry;
			// 보내는 `expected_updated_at`은 지금처럼 보내기 직전에 읽은 작업본의 값이다.
			const latestDraft = await client.entries.get({ id, locale, draft: true });
			const published = await client.entries.get({ id, locale, draft: false });
			const result = await client.entries.update({
				id,
				locale,
				slug: published.slug,
				fields: published.fields,
				...(hasBody ? { body: published.body } : {}),
				expected_updated_at: latestDraft.updated_at,
			});
			if (Array.isArray(result)) return false;
			core.clearTimer();
			core.update((s) => replaced(s, result, hasBody));
			core.invalidate();
			core.notify({ kind: "reverted" });
			return true;
		});
		return done === true;
	}

	/** 차례가 오면 저장한 뒤 복제한다. 화면에 붙어 있으면 복제본을 돌려준다. 그사이 친 글이 있으면 그 이동은 여느 나가기처럼 묻는다. */
	async function duplicate(): Promise<Entry | null> {
		if (busy() || holdForUploads()) return null;
		return core.enqueue("duplicate", async () => {
			const ready = await core.ensureSaved();
			if (!ready) return null;
			const copy = await client.entries.duplicate({ id: ready.id });
			core.invalidate();
			core.notify({ kind: "duplicated" });
			return copy;
		});
	}

	/** 휴지통으로 보낸다. 화면에 붙어 있을 때 끝났으면 `true`이고, 그 뒤 목록으로 가는 이동은 막지 않는다. */
	async function trash(): Promise<boolean> {
		if (!persisted()) return false;
		const done = await core.enqueue("trash", async () => {
			await client.trash.move({ id: core.state().entry.id });
			core.invalidate();
			core.invalidateTrash();
			core.discard();
			return true;
		});
		return done === true;
	}

	/**
	 * 지금 언어를 원문 언어로 삼는다. 그사이 다른 곳에서 내용이 바뀌면 다른 서버 응답과 같은 전이로 반영한다.
	 * 저장하지 않은 글은 그대로 지키고, 화면에 붙어 있을 때 끝났으면 `true`.
	 */
	async function setSourceLocale(): Promise<boolean> {
		if (!persisted()) return false;
		const done = await core.enqueue("setSourceLocale", async () => {
			const { id, locale } = core.state().entry;
			const next = await client.entries.setSourceLocale({ id, locale });
			core.applyServerEntry(next);
			core.invalidate();
			return true;
		});
		return done === true;
	}

	/**
	 * 지금 번역 언어를 발행본과 함께 지우고, 옮겨 갈 원문 언어를 돌려준다. 지우고 나면 세션을 버려 기다리던 자동 저장을
	 * 보내지 않는다. 실패하면 쓰던 글과 자동 저장이 그대로 남는다.
	 */
	async function removeLocale(): Promise<string | null> {
		if (!persisted()) return null;
		return core.enqueue("removeLocale", async () => {
			const { id, locale, source_locale } = core.state().entry;
			await client.entries.removeLocale({ id, locale });
			core.discard();
			core.forgetLocale(id, locale);
			core.invalidate();
			return source_locale;
		});
	}

	/**
	 * 플러그인의 쓰기를 줄에 세우고, 돌려받은 글로 초안을 통째로 바꾼다. 앞선 저장이 끝난 뒤의 `updated_at`을 건넨다. 실패는
	 * 알림으로 띄우지 않고 부른 플러그인에 그대로 돌려준다. 다른 글이나 다른 언어가 오면 초안을 건드리지 않고 거절한다.
	 */
	async function replaceEntry(write: PluginEntryWrite): Promise<Entry> {
		if (!persisted())
			throw new AdminClientError("BAD_REQUEST", "새 글이거나 다른 작업이 진행 중이면 글을 바꿀 수 없다");
		return core.inLine("replaceEntry", async () => {
			const { id, locale, updated_at } = core.state().entry;
			const next = await write(updated_at);
			if (next.id !== id || next.locale !== locale) {
				throw new AdminClientError("BAD_REQUEST", "편집 중인 글과 언어의 결과가 아니면 바꿀 수 없다");
			}
			core.clearTimer();
			core.update((s) => replaced(s, next, hasBody));
			core.invalidate();
			return next;
		});
	}

	/** 차례가 오면 저장하고, 미리 볼 글을 돌려준다. */
	async function preview(): Promise<Entry | null> {
		if (busy()) return null;
		return core.enqueue("preview", () => core.ensureSaved());
	}

	/** 동시 수정 충돌에서 최신본을 불러온다. */
	function loadLatest() {
		const conflict = core.state().conflict;
		if (!conflict) return;
		core.clearTimer();
		core.update((s) => replaced(s, conflict.latestEntry, hasBody));
		core.notify({ kind: "resolved" });
	}

	/** 충돌 창을 닫는다. 창이 열린 동안 막힌 자동 저장을 다시 건다. */
	function closeConflict() {
		core.update(conflictClosed);
		core.schedule();
	}

	/** 동시 수정 충돌에서 내 수정본을 최신본의 시각으로 다시 저장한다. */
	async function keepMine(): Promise<void> {
		const conflict = core.state().conflict;
		if (!conflict) return;
		await core.enqueue("save", async () => {
			const saved = await core.sendSave(conflict.latestEntry.updated_at);
			if (!saved) return null;
			closeConflict();
			core.notify({ kind: "resolved" });
			return saved;
		});
	}

	return {
		holdForUploads,
		publish,
		unpublish,
		revert,
		duplicate,
		trash,
		preview,
		setSourceLocale,
		removeLocale,
		replaceEntry,
		loadLatest,
		keepMine,
		closeConflict,
	};
}
