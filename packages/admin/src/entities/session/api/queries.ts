import { queryOptions } from "@tanstack/react-query";
import type { AdminClient } from "../../../shared/api/client.ts";

// 현재 로그인 세션의 쿼리 키와 읽기. 로그인·로그아웃 뒤 `sessionQueries.all`로 갱신한다.

export const sessionQueries = {
	all: ["session"] as const,
	/** 현재 로그인된 관리자 정보(미인증이면 `{ admin: null }`). */
	current: (client: AdminClient) =>
		queryOptions({
			queryKey: [...sessionQueries.all, "current"] as const,
			queryFn: () => client.session.get({ token: "" }),
		}),
};
