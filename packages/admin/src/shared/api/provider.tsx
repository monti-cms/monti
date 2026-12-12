import { QueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext } from "react";
import type { AdminClient } from "./client.ts";

// 앱이 화면에 클라이언트를 건네는 자리. 화면은 `useAdminClient`로 받은 클라이언트를 쿼리(`@tanstack/react-query`)에 넘긴다.

const AdminClientContext = createContext<AdminClient | null>(null);

/** 앱 한 벌의 쿼리 캐시. 일부러 낸 오류가 바로 보이도록 실패한 읽기를 다시 시도하지 않는다. */
export function createAdminQueryClient(): QueryClient {
	return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

export function AdminClientProvider({ client, children }: { client: AdminClient; children: ReactNode }) {
	return <AdminClientContext value={client}>{children}</AdminClientContext>;
}

/** 화면이 쓰는 비동기 클라이언트. `AdminClientProvider` 안에서만 쓴다. */
export function useAdminClient(): AdminClient {
	const client = useContext(AdminClientContext);
	if (client === null) throw new Error("AdminClientProvider 안에서만 쓸 수 있다");
	return client;
}
