import { compareEntryVersions } from "@monti-cms/core/entry-version";
import type { Entry } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { isEntryResponse } from "../../../shared/api/entry-response.ts";
import {
	afterSave,
	conflictKind,
	hasDraftChanges,
	type SaveReason,
	type SessionState,
	saveRequest,
	sendEnded,
	sendStarted,
	slugRejected,
	staleConflict,
	type UnconfirmedSave,
} from "../model/editor-session.ts";
import { isOwnSaveResult } from "./editor-publication-lineage.ts";
import type { SessionCore } from "./editor-session-core.ts";
import type { SessionHandlers } from "./editor-session-types.ts";

export const RECOVERY_DELAYS = [1000, 2000, 4000, 8000, 15000, 30000] as const;

interface SaveContext
	extends Pick<
		SessionCore,
		"client" | "collection" | "hasBody" | "state" | "clearTimer" | "notify" | "openSettings" | "invalidate"
	> {
	collectionKey: string;
	handlers: { current: SessionHandlers };
	update: (change: (s: SessionState) => SessionState, ownSave?: boolean) => void;
	resetLineage: () => void;
	isAttached: () => boolean;
	isDiscarded: () => boolean;
	canRecover: () => boolean;
	recoveryEpoch: () => number;
}

/** 세션의 저장 요청과 응답 불명 확인. 호출자는 저장 줄의 차례와 자동 확인 시점을 맡는다. */
export function createSessionSave(context: SaveContext) {
	const {
		client,
		collection,
		collectionKey,
		hasBody,
		state,
		clearTimer,
		notify,
		openSettings,
		invalidate,
		update,
		handlers,
		resetLineage,
		isAttached,
		isDiscarded,
		canRecover,
		recoveryEpoch,
	} = context;
	/** 저장이 슬러그 중복으로 거절되었다. */
	function slugTaken(): null {
		update(slugRejected);
		notify({ kind: "slugTaken" });
		openSettings();
		return null;
	}

	/** 본문 컬렉션에서도 최초 저장 본문은 생략될 수 있다. 이미 검토한 사본에 있던 본문은 조회가 누락해서는 안 된다. */
	function knownBody(expected: string): boolean {
		if (!hasBody) return false;
		const current = state();
		if (current.unconfirmed?.version === expected) return current.unconfirmed.bodyKnown;
		const compared = current.conflict?.latestEntry;
		return (compared?.version === expected ? compared : current.entry).body !== undefined;
	}

	/** `CONFLICT`면 다시 읽어 주소 중복과 동시 수정을 가른다(AC 공통 계약). */
	async function rejected(error: unknown, expected: string | null): Promise<null> {
		if (!(error instanceof AdminClientError) || error.code !== "CONFLICT") {
			notify({ kind: "error", error });
			return null;
		}
		if (expected === null) return slugTaken();
		const { id, locale } = state().entry;
		const latest = await client.entries.get({ id, locale, draft: true }).catch(() => null);
		if (
			!isEntryResponse(latest, { id, locale, collection: collectionKey, bodyRequired: knownBody(expected) }) ||
			compareEntryVersions(latest.version, expected) < 0
		) {
			notify({ kind: "error", error });
			return null;
		}
		if (conflictKind(expected, latest) === "slug") return slugTaken();
		update((s) => staleConflict(s, latest, collection, hasBody));
		return null;
	}

	/** 성공 여부를 알 수 없는 기존 글 쓰기만 복구 대상으로 기록한다. 새 글 만들기는 이 규칙으로 재실행하지 않는다. */
	function unconfirmed(review: UnconfirmedSave, reason: SaveReason, error: unknown) {
		const prior = state().unconfirmed;
		const unknown = !(error instanceof AdminClientError) || error.code === "INTERNAL_ERROR";
		if (!unknown && !prior) return;
		clearTimer();
		if (!unknown) {
			// 앞선 쓰기는 아직 결과를 모른다. 새 요청의 명시적 거절이 앞선 쓰기의 종료를 보장하지 않는다.
			update((s) => ({ ...s, unconfirmed: prior && { ...prior, recovery: { kind: "stopped" } } }));
			return;
		}
		const automatic = reason === "auto" || reason === "recovery";
		const same = prior?.id === review.id && prior.locale === review.locale && prior.version === review.version;
		// 같은 미확인 저장의 확인과 쓰기가 다시 실패해도 이미 늘어난 대기 간격을 되돌리지 않는다.
		const recovery =
			same && prior.recovery.kind === "active"
				? prior.recovery
				: automatic
					? { kind: "active" as const, step: 0 }
					: { kind: "on-edit" as const };
		update((s) => ({
			...s,
			unconfirmed: { ...review, recovery },
			// 비교에서 골라 다시 쓰던 응답을 잃었다면 그때 비교한 사본도 더 이상 최신이라고 확인할 수 없다.
			conflict: s.conflict?.latestEntry.version === review.version ? null : s.conflict,
		}));
	}

	async function sendSave(expected?: string, reason: SaveReason = "button"): Promise<Entry | null> {
		const sent = state().draft;
		const from = state().entry;
		const request = saveRequest(state(), collectionKey, hasBody, expected);
		const review: UnconfirmedSave | null =
			"update" in request
				? {
						id: from.id,
						locale: from.locale,
						version: expected ?? from.version,
						bodyKnown: knownBody(expected ?? from.version),
						recovery: { kind: "stopped" },
					}
				: null;
		const ownResult =
			isAttached() && expected === undefined && "update" in request
				? handlers.current.captureOwnSave?.(from)
				: undefined;
		update(sendStarted);
		try {
			let entry: Entry;
			try {
				const result =
					"create" in request
						? await client.entries.create(request.create)
						: await client.entries.update(request.update);
				if (
					review &&
					(!isEntryResponse(result, {
						id: review.id,
						locale: review.locale,
						collection: collectionKey,
						bodyRequired: hasBody,
					}) ||
						compareEntryVersions(result.version, review.version) <= 0)
				) {
					throw new AdminClientError("INTERNAL_ERROR", "요청을 처리하지 못했어요");
				}
				entry = result as Entry;
			} catch (error) {
				if (review) unconfirmed(review, reason, error);
				return await rejected(error, review?.version ?? null);
			}
			const ownSave =
				expected === undefined && state().entry === from && isOwnSaveResult(from, entry, "create" in request);
			if (!ownSave) resetLineage();
			update((s) => afterSave(s, sent, entry), ownSave);
			if (ownSave) ownResult?.(entry);
			invalidate();
			if ("create" in request) {
				handlers.current.entryCreated?.(entry);
				if (isAttached()) handlers.current.created(entry);
			}
			return entry;
		} finally {
			update(sendEnded);
		}
	}

	/** 복구 조회도 저장 줄에 선다. 그 뒤 쓰기를 하더라도 보았던 원래 버전으로만 보낸다. */
	async function confirmSave(reason: SaveReason): Promise<Entry | null> {
		const prior = state().unconfirmed;
		if (!prior) return null;
		const automatic = reason === "recovery";
		if (automatic && (!canRecover() || prior.recovery.kind !== "active")) return null;
		clearTimer();
		const epoch = recoveryEpoch();
		const review: UnconfirmedSave =
			automatic && prior.recovery.kind === "active"
				? {
						...prior,
						recovery: { kind: "active", step: Math.min(prior.recovery.step + 1, RECOVERY_DELAYS.length - 1) },
					}
				: prior;
		update((s) => ({ ...s, unconfirmed: review }));
		let latest: Entry;
		try {
			latest = await client.entries.get({ id: review.id, locale: review.locale, draft: true });
			if (
				!isEntryResponse(latest, {
					id: review.id,
					locale: review.locale,
					collection: collectionKey,
					bodyRequired: review.bodyKnown,
				}) ||
				compareEntryVersions(latest.version, review.version) < 0
			)
				throw new AdminClientError("INTERNAL_ERROR", "요청을 처리하지 못했어요");
		} catch (error) {
			if (!automatic) notify({ kind: "error", error });
			return null;
		}
		if (isDiscarded() || (automatic && (!canRecover() || recoveryEpoch() !== epoch)) || state().unconfirmed !== review)
			return null;
		if (latest.version !== review.version) {
			update((s) => staleConflict(s, latest, collection, hasBody));
			return null;
		}
		// 같은 버전을 다시 읽어도 앞선 쓰기가 뒤늦게 적용될 수 있다. 자동 복구는 값이 같으면 쓰지 않고,
		// 사용자가 저장을 선택했을 때에는 같은 값이어도 원래 버전으로 써서 두 요청의 경쟁을 확정한다.
		if (automatic && !hasDraftChanges(state())) return null;
		return sendSave(state().entry.version === review.version ? undefined : review.version, reason);
	}

	return { sendSave, confirmSave };
}
