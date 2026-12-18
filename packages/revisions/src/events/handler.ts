import type { Monti, MontiEvent } from "@monti-cms/core";
import { lockEntryLocale } from "../db/locks";
import {
	deleteCollectionRevisions,
	deleteLocaleRevisions,
	deleteOrphanRevisions,
	hasDraftCopy,
	insertRevision,
	isUndefinedTableError,
	pruneOldRevisions,
	storedCollections,
} from "../db/queries";
import type { PublishedSnapshot, RemovedLocaleRef, RevisionsPluginOptions } from "../types";

/** 이력 기록 또는 정리가 필요한 이벤트인지 판별한다. */
function isTrackedEvent(event: MontiEvent): boolean {
	return (
		event.operation === "entries.publish" ||
		event.operation === "entries.removeLocale" ||
		event.operation === "trash.delete" ||
		event.operation === "schema.update"
	);
}

/** 발행 이벤트를 자문 잠금·작업본 생존 확인 아래 기록하고 초과분을 정리한다. */
async function recordPublish(monti: Monti, entry: PublishedSnapshot, maxPerLocale: number | undefined): Promise<void> {
	let checkedDraft = false;
	try {
		await monti.transaction(async (_tx, trx) => {
			await lockEntryLocale(trx, entry.id, entry.locale);
			const alive = await hasDraftCopy(trx, entry.collection, entry.id, entry.locale);
			checkedDraft = true;
			if (!alive) return;
			await insertRevision(trx, entry);
			if (maxPerLocale !== undefined) await pruneOldRevisions(trx, entry.id, entry.locale, maxPerLocale);
		});
	} catch (error) {
		if (!checkedDraft && isUndefinedTableError(error)) return;
		throw error;
	}
}

/** 제거된 언어의 이력을 자문 잠금 아래 삭제한다. */
async function cleanupRemovedLocale(monti: Monti, removed: RemovedLocaleRef): Promise<void> {
	await monti.transaction(async (_tx, trx) => {
		await lockEntryLocale(trx, removed.id, removed.locale);
		await deleteLocaleRevisions(trx, removed.id, removed.locale);
	});
}

/** 단일 컬렉션의 삭제·고아 이력을 짧은 트랜잭션으로 정리한다. 컬렉션 테이블 누락(`42P01`)만 무시한다. */
async function sweepCollection(monti: Monti, collection: string, active: ReadonlySet<string>): Promise<void> {
	if (!active.has(collection)) {
		await monti.transaction(async (_tx, trx) => deleteCollectionRevisions(trx, collection));
		return;
	}
	try {
		await monti.transaction(async (_tx, trx) => deleteOrphanRevisions(trx, collection));
	} catch (error) {
		if (!isUndefinedTableError(error)) throw error;
	}
}

/** `trash.delete`·`schema.update` 뒤 사라진 컬렉션·글의 이력을 정리하는 단일 멱등 정리 루틴. */
async function sweepOrphans(monti: Monti): Promise<void> {
	const schema = await monti.schema.get();
	const active = new Set(Object.keys(schema.collections));
	const collections = await monti.transaction(async (_tx, trx) => storedCollections(trx));
	for (const collection of collections) await sweepCollection(monti, collection, active);
}

/** 이벤트 종류에 따라 기록 또는 정리를 실행한다. */
async function dispatchEvent(event: MontiEvent, monti: Monti, maxPerLocale: number | undefined): Promise<void> {
	if (event.operation === "entries.publish") {
		await recordPublish(monti, event.output as PublishedSnapshot, maxPerLocale);
		return;
	}
	if (event.operation === "entries.removeLocale") {
		await cleanupRemovedLocale(monti, event.output as RemovedLocaleRef);
		return;
	}
	await sweepOrphans(monti);
}

/** 오류 콜백을 격리해 호출한다: 콜백 자체가 던져도 큐가 멈추지 않는다. */
function reportError(onError: RevisionsPluginOptions["onError"], error: unknown, event: MontiEvent): void {
	try {
		onError?.(error, event);
	} catch {
		// 오류 콜백 자체의 실패는 격리해 후속 이벤트 처리를 이어간다.
	}
}

/**
 * 내부 직렬 큐 기반 `onEvent` 핸들러를 만든다. 작업 Promise를 그대로 반환하므로 코어의 `monti.flushEvents()`가
 * 모든 기록·정리 완료를 자연스럽게 기다린다.
 */
export function createEventHandler(options: RevisionsPluginOptions) {
	let queue: Promise<void> = Promise.resolve();

	async function runSafely(event: MontiEvent, monti: Monti): Promise<void> {
		try {
			await dispatchEvent(event, monti, options.maxPerLocale);
		} catch (error) {
			reportError(options.onError, error, event);
		}
	}

	return function onEvent(event: MontiEvent, ctx: { monti: Monti }): Promise<void> | undefined {
		if (!isTrackedEvent(event)) return undefined;
		const next = queue.then(() => runSafely(event, ctx.monti));
		queue = next;
		return next;
	};
}
