import { AdminClientError } from "../../../shared/api/client.ts";
import { matchesPublicationReview, type PublicationReview } from "../../../shared/api/publication-review.ts";
import { losesWork, publicationAcknowledged, slugRejected, staleConflict } from "../model/editor-session.ts";
import type { PublishCheck, SessionCore } from "./editor-session-core.ts";

interface PublicationChecks {
	busy: () => boolean;
	persisted: () => boolean;
	holdForUploads: () => boolean;
	fieldsReady: () => boolean;
}

/** 글 발행·취소. 검토한 값을 먼저 보존하고 차례가 와도 다른 서버 버전으로 바꾸지 않는다. */
export function sessionPublication(core: SessionCore, checks: PublicationChecks) {
	const { client, collection, hasBody } = core;
	const { reviewPublication } = core;
	const canPublish = () => !checks.busy() && !checks.holdForUploads() && checks.fieldsReady();
	let checking = false;

	async function passes(check: PublishCheck): Promise<boolean> {
		if (checking) return false;
		checking = true;
		try {
			await check.prepare?.();
		} finally {
			checking = false;
		}
		return canPublish() && check.atTurn();
	}

	async function rejected(kind: "publish" | "unpublish", error: unknown, review: PublicationReview): Promise<null> {
		if (!(error instanceof AdminClientError) || error.code !== "CONFLICT") throw error;
		const { id, locale } = review;
		const latest = await client.entries.get({ id, locale, draft: true }).catch(() => null);
		core.invalidate();
		if (!latest) throw error;
		if (matchesPublicationReview(review, latest)) {
			if (kind !== "publish") throw error;
			core.update(slugRejected);
			core.notify({ kind: "slugTaken" });
			core.openSettings();
			return null;
		}
		if (losesWork(core.state())) {
			core.clearTimer();
			core.update((s) => staleConflict(s, latest, collection, hasBody));
		} else {
			core.applyServerEntry(latest);
			core.notify({ kind: kind === "publish" ? "publishStale" : "unpublishStale" });
		}
		return null;
	}

	/** 직접 공개·취소가 성공한 그 응답으로만 선택을 해제한다. 그사이 다시 고른 행은 목록이 지킨다. */
	async function writePublication<T>(id: string, write: () => Promise<T>): Promise<T> {
		const deselect = core.capturePublicationDeselect(id);
		const result = await write();
		deselect?.();
		return result;
	}

	async function publish(publishedAt?: string, check?: PublishCheck, review = reviewPublication()): Promise<void> {
		if (!canPublish() || (check && !(await passes(check)))) return;
		await core.enqueue("publish", async () => {
			if (!core.canEnsureSaved() || checks.holdForUploads() || !checks.fieldsReady() || (check && !check.atTurn()))
				return null;
			// 내 저장 응답만 작업본 버전을 앞으로 옮길 수 있다. 이미 검토한 공개본 값은 그대로 둔다.
			let request = review;
			if (core.advanceReviewedDraft(review)) {
				const ready = await core.ensureSaved();
				if (!ready) return null;
				request = core.advanceReviewedDraft(review) ?? review;
			}
			const at = publishedAt === undefined ? {} : { published_at: publishedAt };
			try {
				const published = await writePublication(request.id, () => client.entries.publish({ ...request, ...at }));
				core.update((s) => publicationAcknowledged(s, published));
				const latest = await client.entries
					.get({ id: request.id, locale: request.locale, draft: true })
					.catch(() => null);
				if (latest) core.applyServerEntry(latest);
				await core.syncPublicationQueries();
				core.invalidate();
				core.notify({ kind: "published" });
				return published;
			} catch (error) {
				return rejected("publish", error, request);
			}
		});
	}

	async function unpublish(review = reviewPublication()): Promise<boolean> {
		if (!checks.persisted()) return false;
		const done = await core.enqueue("unpublish", async () => {
			const request = core.advanceReviewedDraft(review) ?? review;
			try {
				const next = await writePublication(request.id, () => client.entries.unpublish(request));
				core.applyServerEntry(next);
				await core.syncPublicationQueries();
				core.invalidate();
				core.notify({ kind: "unpublished" });
				return true;
			} catch (error) {
				return rejected("unpublish", error, request);
			}
		});
		return done === true;
	}
	return { publish, unpublish, reviewPublication };
}
