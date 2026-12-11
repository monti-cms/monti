import { z } from "zod";
import type { ReadContext } from "../../engine/types";
import { MAX_INTEGER } from "./input";

/** 목록 작업이 돌려주는 것: 이번 페이지의 항목과, 페이지로 자르기 전 조건에 맞는 전체 개수. */
export interface ListResult<T> {
	items: T[];
	total: number;
}

/**
 * 여러 조회 문장을 같은 DB 스냅샷에서 실행한다. 이미 트랜잭션 안이면 그 연결을 그대로 쓰고, 바깥 읽기 호출이면 읽기 전용
 * `REPEATABLE READ` 트랜잭션을 열어 개수·페이지·상세 조회 사이에 동시 쓰기가 끼어들지 않게 한다.
 */
export async function inReadSnapshot<T>(ctx: ReadContext, run: (snapshot: ReadContext) => Promise<T>): Promise<T> {
	if (ctx.db.isTransaction) return run(ctx);
	return ctx.db
		.transaction()
		.setIsolationLevel("repeatable read")
		.setAccessMode("read only")
		.execute((trx) => run({ ...ctx, db: trx }));
}

/** 목록 입력이 함께 받는 정렬 방향과 페이지: `limit`은 1~200, `offset`은 0~`MAX_INTEGER`. */
export const pageShape = {
	order: z.enum(["asc", "desc"]).optional(),
	limit: z.number().int().min(1).max(200).optional(),
	offset: z.number().int().min(0).max(MAX_INTEGER).optional(),
};

/** 목록 검색어: 1~200자. */
export const searchInput = z.string().min(1).max(200);

/** 목록 입력의 배열 값: 1~100개. */
export function listOf<T extends z.ZodType>(item: T) {
	return z.array(item).min(1).max(100);
}

/** 생략한 페이지 값의 기본값: 처음부터 50개. */
export function pageOf(input: { limit?: number; offset?: number }): { limit: number; offset: number } {
	return { limit: input.limit ?? 50, offset: input.offset ?? 0 };
}

/** `search`를 어디에든 담은 값을 찾는 `ilike` 패턴. `%`·`_`·`\`는 와일드카드가 아닌 글자 그대로 찾는다. */
export function containsPattern(search: string): string {
	return `%${search.replace(/[\\%_]/g, "\\$&")}%`;
}
