import type { Entry } from "../../../data/types.ts";
import type { PluginEntryWrite } from "../../../entities/plugin/model/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { validateForPublish } from "../model/editor-model.ts";
import { conflictClosed, isBusy, isNewEntry, missingFound, replaced } from "../model/editor-session.ts";

import { sessionPublication } from "./editor-publication.ts";
import type { SessionCore } from "./editor-session-core.ts";

// 편집 세션의 글 작업: 발행 · 발행 취소 · 되돌리기 · 복제 · 휴지통 · 미리보기 · 원문 언어 바꾸기 · 언어 지우기 ·
// 플러그인의 글 바꾸기 · 충돌 선택.
// 모두 세션의 줄에 서고, 차례가 왔을 때 세션의 지금 상태를 읽는다.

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

	const publication = sessionPublication(core, { busy, persisted, holdForUploads, fieldsReady });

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
		...publication,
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
