import { type RawBuilder, sql } from "kysely";
import { MontiError } from "../../engine/errors";
import { timestampInput } from "./input";

/** 쓰기가 받는 `expected_updated_at`: 수정할 대상을 읽어 둔 때의 `updated_at`. 생략하면 확인 없이 저장한다. */
export const expectedUpdatedAtInput = timestampInput.optional();

/**
 * 행을 고칠 때 넣을 새 `updated_at`: 이 문장이 실행되는 시각(밀리초)이되 열 `column`의 이전 값보다 적어도 1ms 뒤다.
 * `statement_timestamp()`는 문장마다 새로 구하되 한 문장 안에서는 같으므로, 긴 트랜잭션에서도 실제 쓰기 시각을 기록하고
 * 같은 트랜잭션 안에서 거듭 고쳐도 시각이 앞으로만 간다.
 */
export function nextUpdatedAt(column = "updated_at"): RawBuilder<Date> {
	return sql<Date>`greatest(date_trunc('milliseconds', statement_timestamp()), ${sql.ref(column)} + interval '1 millisecond')`;
}

/** `expected`를 주었는데 잠근 행의 `updated_at`과 밀리초까지 다르면, 읽어 둔 뒤 다른 수정이 저장된 것이라 거절한다. */
export function rejectStale(expected: string | undefined, current: Date): void {
	if (expected !== undefined && new Date(expected).getTime() !== current.getTime()) {
		throw new MontiError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
}
