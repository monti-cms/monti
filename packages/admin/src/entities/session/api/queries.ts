import { type QueryClient, queryOptions } from "@tanstack/react-query";
import type { AdminClient } from "../../../shared/api/client.ts";

// 현재 로그인 세션의 쿼리 키와 읽기 · 로그아웃 정리.

const SESSION_ALL = ["session"] as const;
const SESSION_CURRENT = [...SESSION_ALL, "current"] as const;
const sessionEpochs = new WeakMap<QueryClient, number>();

export const sessionQueries = {
	all: SESSION_ALL,
	currentKey: SESSION_CURRENT,
	/** 현재 로그인된 관리자 정보(미인증이면 `{ admin: null }`). */
	current: (client: AdminClient) =>
		queryOptions({
			queryKey: SESSION_CURRENT,
			queryFn: () => client.session.get(),
		}),
};

/** 현재 `QueryClient`의 세션 세대 번호. 로그아웃이나 새 로그인으로 세션이 바뀔 때마다 증가한다. */
export function sessionEpochOf(queryClient: QueryClient): number {
	return sessionEpochs.get(queryClient) ?? 0;
}

/** 세션 세대 번호를 올려 이전 세션에서 시작한 늦은 쓰기 응답이 캐시를 덮어쓰지 못하게 한다. */
export function bumpSessionEpoch(queryClient: QueryClient): void {
	sessionEpochs.set(queryClient, sessionEpochOf(queryClient) + 1);
}

/** 쓰기 시작 시점의 로그인 세션이 아직 유효한지 판별한다. 로그아웃·세션 만료 뒤 도착한 늦은 응답의 캐시 오염을 막는다. */
export function isSameActiveSession(queryClient: QueryClient, epochAtStart: number): boolean {
	if (sessionEpochOf(queryClient) !== epochAtStart) return false;
	const current = queryClient.getQueryData<{ admin: unknown }>(SESSION_CURRENT);
	return current === undefined || current.admin !== null;
}

/**
 * 로그아웃한다. `session.delete`가 성공하면 세대 번호를 올리고 진행 중인 쿼리를 취소한 뒤 세션 캐시를 `{ admin: null }`로 바꾼다.
 * 보호 쿼리 캐시는 보호 화면이 내려가 옵저버가 없는 시점에 `clearProtectedQueries`로 제거해 불필요한 재호출을 막는다.
 */
export async function signOut(client: AdminClient, queryClient: QueryClient): Promise<void> {
	await client.session.delete();
	bumpSessionEpoch(queryClient);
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
