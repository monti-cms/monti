import type { Monti, MontiEvent } from "@monti-cms/core";
import { hasInboxTables, linkedCollections, missingCollection, missingEntry, sweepLinks } from "../db/queries";
import type { InboxPluginOptions } from "../types";

/** 글이나 컬렉션이 영구히 사라질 수 있어 연결을 정리해야 하는 작업. */
const SWEEPING_OPERATIONS: readonly string[] = ["trash.delete", "schema.update"];

/** PostgreSQL `undefined_table`(`42P01`) 오류인지 판별한다. */
function isUndefinedTableError(error: unknown): boolean {
	return Object(error).code === "42P01";
}

/**
 * 컬렉션 하나의 고아 연결을 짧은 트랜잭션으로 정리한다. 스키마에서 빠진 컬렉션은 삭제 시점에도 테이블이 없을 때만 연결을 지워
 * 같은 이름으로 다시 만든 컬렉션의 새 연결을 보호하고, 남아 있는 컬렉션은 글이 사라진 연결만 지운다. 동적 컬렉션 테이블 누락
 * (`42P01`)만 무시하고 인박스 테이블 누락은 그대로 던진다.
 */
async function sweepCollection(monti: Monti, collection: string): Promise<void> {
	try {
		await monti.transaction(async (_tx, trx) => {
			const { collections } = await monti.schema.get();
			const exists = Object.hasOwn(collections, collection);
			await sweepLinks(trx, collection, exists ? missingEntry(collection) : missingCollection(collection));
		});
	} catch (error) {
		if (!isUndefinedTableError(error)) throw error;
		if (!(await monti.transaction(async (_tx, trx) => hasInboxTables(trx)))) throw error;
	}
}

/** 사라진 글과 컬렉션의 연결을 정리한다. 여러 번 실행해도 결과가 같다. */
async function sweepOrphans(monti: Monti): Promise<void> {
	const collections = await monti.transaction(async (_tx, trx) => linkedCollections(trx));
	for (const collection of collections) await sweepCollection(monti, collection);
}

/** 오류 콜백을 격리해 호출한다: 콜백 자체가 던져도 큐가 멈추지 않는다. */
function reportError(onError: InboxPluginOptions["onError"], error: unknown, event: MontiEvent): void {
	try {
		onError?.(error, event);
	} catch {
		// 오류 콜백 자체의 실패는 격리해 후속 이벤트 처리를 이어간다.
	}
}

/**
 * 내부 직렬 큐 기반 `onEvent` 핸들러를 만든다. 작업 Promise를 그대로 반환하므로 코어의 `monti.flushEvents()`가 정리가 끝날
 * 때까지 기다린다.
 */
export function createEventHandler(options: InboxPluginOptions) {
	let queue: Promise<void> = Promise.resolve();

	async function sweepSafely(event: MontiEvent, monti: Monti): Promise<void> {
		try {
			await sweepOrphans(monti);
		} catch (error) {
			reportError(options.onError, error, event);
		}
	}

	return function onEvent(event: MontiEvent, ctx: { monti: Monti }): Promise<void> | undefined {
		if (!SWEEPING_OPERATIONS.includes(event.operation)) return undefined;
		queue = queue.then(() => sweepSafely(event, ctx.monti));
		return queue;
	};
}
