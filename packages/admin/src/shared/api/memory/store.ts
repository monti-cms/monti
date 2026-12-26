import type { Action, CoreOut } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { type AdminClient, AdminClientError } from "../client.ts";

// 메모리 어댑터의 바탕: 픽스처 한 벌을 쥔 저장소와, 작업 하나를 순수 함수로 적는 틀.

/** 픽스처 한 벌을 쥔 저장소. 바꿀 때마다 새 객체로 갈아 끼우므로 `getSnapshot`은 바뀌기 전까지 같은 값을 돌려준다. */
export interface FixtureStore {
	getSnapshot: () => Fixtures;
	update: (change: (prev: Fixtures) => Fixtures) => void;
	subscribe: (listener: () => void) => () => void;
}

export function createFixtureStore(initial: Fixtures): FixtureStore {
	let current = initial;
	const listeners = new Set<() => void>();
	return {
		getSnapshot: () => current,
		update: (change) => {
			const next = change(current);
			if (next === current) return;
			current = next;
			for (const listener of listeners) listener();
		},
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
}

/** 작업 하나의 결과: 돌려줄 값과, 바뀐 픽스처(읽기는 없다), 그리고 시험 실행(`dryRun`)이 아닐 때만 실행할 커밋 훅. */
export interface Step<O> {
	out: O;
	next?: Fixtures;
	commit?: () => void;
}

type Handler<R extends keyof AdminClient, A extends keyof AdminClient[R]> = AdminClient[R][A] extends (
	...args: infer P
) => Promise<unknown>
	? (
			state: Fixtures,
			...args: P
		) => Step<[R, A] extends ["session", "create"] ? { ok: true } : CoreOut<R, A & Action<R>>>
	: never;

/** 리소스 `R`의 작업마다, 지금 픽스처와 입력을 받아 결과를 내는 순수 함수. 입력은 HTTP 규약을 따르고 결과는 core 원본(`Date` 유지)이다. */
export type Handlers<R extends keyof AdminClient> = { [A in keyof AdminClient[R]]: Handler<R, A> };

/** id로 찾는다. 없으면 core처럼 `NOT_FOUND`. */
export function found<T extends { id: string }>(items: readonly T[], id: string, what: string): T {
	const item = items.find((candidate) => candidate.id === id);
	if (item === undefined) throw new AdminClientError("NOT_FOUND", `${what}이(가) 없다: ${id}`);
	return item;
}

/** id가 같은 항목을 `change`로 바꾼 새 목록. */
export function replaced<T extends { id: string }>(items: readonly T[], id: string, change: (item: T) => T): T[] {
	return items.map((item) => (item.id === id ? change(item) : item));
}

/** `key`를 뺀 새 레코드. */
export function omit<T>(record: Record<string, T>, key: string): Record<string, T> {
	return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

/** 목록 입력의 페이지(core와 같이 기본 50개). 한 쪽은 1~200개이고, 벗어나면 거절한다. */
export function paged<T>(items: readonly T[], input: { limit?: number; offset?: number } | undefined) {
	const { limit = 50, offset = 0 } = input ?? {};
	if (!Number.isInteger(limit) || limit < 1 || limit > 200 || !Number.isInteger(offset) || offset < 0) {
		throw new AdminClientError("BAD_REQUEST", `페이지 범위를 벗어났다: limit ${limit}, offset ${offset}`);
	}
	return { items: items.slice(offset, offset + limit), total: items.length };
}

/** 정렬 값이 같을 때의 순서: 늘 `id` 오름차순. */
export const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** `id`가 `scope`의 활성 폴더가 아니면 거절한다. `null`(맨 위)과 생략은 받는다. */
export function rejectFolder(state: Fixtures, id: string | null | undefined, scope: string): void {
	if (id === null || id === undefined) return;
	if (state.folders.some((folder) => folder.id === id && folder.scope === scope)) return;
	throw new AdminClientError("BAD_REQUEST", `"${scope}" 범위의 폴더가 아니다: ${id}`);
}
