import type { ErrorCode } from "@monti-cms/core";
import { CoreError } from "../types.ts";

export type Uuid = `${string}-${string}-${string}-${string}-${string}`;

/** 정해진 순서의 uuid 모양 id: 같은 시나리오는 늘 같은 id를 갖는다(스토리와 테스트가 id를 적을 수 있다). */
export function idFactory(prefix: number): () => Uuid {
	let next = 0;
	return () => {
		next += 1;
		const tail = next.toString(16).padStart(12, "0");
		return `${prefix.toString(16).padStart(8, "0")}-0000-4000-8000-${tail}`;
	};
}

export function fail(code: ErrorCode, message: string): never {
	throw new CoreError(code, message);
}

/** 바깥에 내보내는 값은 복사본이다: 받은 쪽이 고쳐도 fixture 상태는 그대로다. */
export const copyOf = <T>(value: T): T => structuredClone(value);

/** 목록의 페이지 값: `limit` 1–200(기본 50), `offset` 0 이상(기본 0). 밖이면 `BAD_REQUEST`. */
function pageOf(input: { limit?: number; offset?: number }): { limit: number; offset: number } {
	const limit = input.limit ?? 50;
	const offset = input.offset ?? 0;
	if (!Number.isInteger(limit) || limit < 1 || limit > 200) fail("BAD_REQUEST", "limit은 1–200이다");
	if (!Number.isInteger(offset) || offset < 0) fail("BAD_REQUEST", "offset은 0 이상이다");
	return { limit, offset };
}

/** 검색어: 1–200자. */
export function checkSearch(search: string | undefined): void {
	if (search !== undefined && (search.length < 1 || search.length > 200)) fail("BAD_REQUEST", "검색어는 1–200자다");
}

/** 대소문자를 가리지 않고 들어 있는지. */
export const contains = (value: unknown, search: string): boolean =>
	typeof value === "string" && value.toLowerCase().includes(search.toLowerCase());

/** 정렬할 값: 날짜는 시각, 나머지는 그대로. 빈 값은 null(방향과 관계없이 마지막). */
function sortable(value: unknown): string | number | boolean | null {
	if (value instanceof Date) return value.getTime();
	if (value === undefined || value === null || value === "") return null;
	return value as string | number | boolean;
}

/** `sort` 값 순(`order` 기본 내림차순, 빈 값은 마지막), 같으면 id 오름차순. */
export function sortRows<T extends { id: string }>(rows: T[], read: (row: T) => unknown, order?: "asc" | "desc") {
	const direction = order === "asc" ? 1 : -1;
	return [...rows].sort((a, b) => {
		const left = sortable(read(a));
		const right = sortable(read(b));
		if (left === null || right === null) {
			if (left !== right) return left === null ? 1 : -1;
		} else if (left !== right) {
			return (left < right ? -1 : 1) * direction;
		}
		return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
	});
}

/** 한 페이지와 자르기 전의 개수. */
export function paged<T>(rows: T[], input: { limit?: number; offset?: number }): { items: T[]; total: number } {
	const { limit, offset } = pageOf(input);
	return { items: rows.slice(offset, offset + limit), total: rows.length };
}

/** 다음 `updated_at`: 지금이되 이전 값보다 적어도 1ms 뒤(core `nextUpdatedAt`). */
export function nextTime(now: Date, previous?: Date): Date {
	if (previous === undefined || now.getTime() > previous.getTime()) return now;
	return new Date(previous.getTime() + 1);
}

/** 쓰기의 `expected_updated_at`이 지금 값과 밀리초까지 다르면 `CONFLICT`(core `rejectStale`). */
export function rejectStale(expected: string | undefined, current: Date): void {
	if (expected !== undefined && new Date(expected).getTime() !== current.getTime()) {
		fail("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
}
