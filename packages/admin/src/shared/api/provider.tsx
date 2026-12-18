import { QueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { AdminClient } from "./client.ts";
import type { UploadTransport } from "./upload-transport.ts";

// 앱이 화면에 클라이언트와 파일 전송기를 건네는 자리. 화면은 `useAdminClient`로 받은 클라이언트를 쿼리(`@tanstack/react-query`)에
// 넘긴다. 화면은 지금이 데모인지 실제 서버인지 모른다.

const AdminClientContext = createContext<{ client: AdminClient; transport: UploadTransport } | null>(null);

/** 앱 한 벌의 쿼리 캐시. 일부러 낸 오류가 바로 보이도록 실패한 읽기를 다시 시도하지 않는다. */
export function createAdminQueryClient(): QueryClient {
	return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

export function AdminClientProvider({
	client,
	transport,
	children,
}: {
	client: AdminClient;
	transport: UploadTransport;
	children: ReactNode;
}) {
	const value = useMemo(() => ({ client, transport }), [client, transport]);
	return <AdminClientContext value={value}>{children}</AdminClientContext>;
}

function useAdminContext() {
	const value = useContext(AdminClientContext);
	if (value === null) throw new Error("AdminClientProvider 안에서만 쓸 수 있다");
	return value;
}

/** 화면이 쓰는 비동기 클라이언트. `AdminClientProvider` 안에서만 쓴다. */
export function useAdminClient(): AdminClient {
	return useAdminContext().client;
}

/** 클라이언트와 함께 건넨 파일 전송기. `AdminClientProvider` 안에서만 쓴다. */
export function useUploadTransport(): UploadTransport {
	return useAdminContext().transport;
}
