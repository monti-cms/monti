import type { Core } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";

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

/** 작업 하나의 결과: 돌려줄 값과, 바뀐 픽스처(읽기는 없다). */
export interface Step<O> {
	out: O;
	next?: Fixtures;
}

type Handler<F> = F extends (...args: infer P) => Promise<infer O> ? (state: Fixtures, ...args: P) => Step<O> : never;

/** 리소스 `R`의 작업마다, 지금 픽스처와 입력을 받아 결과를 내는 순수 함수. */
export type Handlers<R extends keyof Core> = { [A in keyof Core[R]]: Handler<Core[R][A]> };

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

/** 목록 입력의 페이지(core와 같이 기본 50개). */
export function paged<T>(items: readonly T[], input: { limit?: number; offset?: number } | undefined) {
	const offset = input?.offset ?? 0;
	return { items: items.slice(offset, offset + (input?.limit ?? 50)), total: items.length };
}
