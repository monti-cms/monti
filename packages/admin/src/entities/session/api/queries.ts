import { type QueryClient, queryOptions } from "@tanstack/react-query";
import type { AdminClient } from "../../../shared/api/client.ts";

// 현재 로그인 세션의 쿼리 키와 읽기 · 로그아웃 정리.

const SESSION_ALL = ["session"] as const;
const SESSION_CURRENT = [...SESSION_ALL, "current"] as const;

export const sessionQueries = {
	all: SESSION_ALL,
	currentKey: SESSION_CURRENT,
	/** 현재 로그인된 관리자 정보(미인증이면 `{ admin: null }`). */
	current: (client: AdminClient) =>
		queryOptions({
			queryKey: SESSION_CURRENT,
			queryFn: () => client.session.get({ token: "" }),
		}),
};

/**
 * 로그아웃한다. `session.delete`가 성공하면 진행 중인 쿼리를 취소하고 세션 캐시를 `{ admin: null }`로 바꾼다.
 * 보호 쿼리 캐시는 보호 화면이 내려가 옵저버가 없는 시점에 `clearProtectedQueries`로 제거해 불필요한 재호출을 막는다.
 */
export async function signOut(client: AdminClient, queryClient: QueryClient): Promise<void> {
	await client.session.delete({ token: "" });
	await queryClient.cancelQueries();
	queryClient.setQueryData(SESSION_CURRENT, { admin: null });
}

/** 활성 옵저버가 없는 보호 쿼리 캐시(세션 제외)를 모두 지운다. */
export function clearProtectedQueries(queryClient: QueryClient): void {
	queryClient.removeQueries({
		type: "inactive",
		predicate: (query) => query.queryKey[0] !== SESSION_ALL[0],
	});
}
