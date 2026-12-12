import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useSyncExternalStore } from "react";
import type { Fixtures } from "../../fixtures/scenarios.ts";
import type { AdminClient } from "./client.ts";
import type { MemoryClient } from "./memory-client.ts";

// 앱이 화면에 클라이언트를 건네는 자리. 화면은 `useAdminClient`로 받은 클라이언트를 쿼리(`@tanstack/react-query`)에 넘긴다.

const AdminClientContext = createContext<MemoryClient | null>(null);

/** 앱 한 벌의 쿼리 캐시. 일부러 낸 오류가 바로 보이도록 실패한 읽기를 다시 시도하지 않는다. */
export function createAdminQueryClient(): QueryClient {
	return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

export function AdminClientProvider({ client, children }: { client: MemoryClient; children: ReactNode }) {
	return <AdminClientContext value={client}>{children}</AdminClientContext>;
}

function useMemoryClient(): MemoryClient {
	const client = useContext(AdminClientContext);
	if (client === null) throw new Error("AdminClientProvider 안에서만 쓸 수 있다");
	return client;
}

/** 화면이 쓰는 비동기 클라이언트. `AdminClientProvider` 안에서만 쓴다. */
export const useAdminClient = (): AdminClient => useMemoryClient();

// 임시 다리(Slice 2-B에서 없앤다): 아직 쿼리로 옮기지 않은 화면(`src/screens/*`)이 픽스처 한 벌을 직접 읽고 고친다.
// 클라이언트와 같은 저장소를 쓰므로 어느 쪽에서 고쳐도 서로 보인다. 다리로 고치면 쿼리 캐시를 모두 무효로 해 다시 읽게 한다.

/** 지금 픽스처 한 벌(임시 다리). */
export function useFixtures(): Fixtures {
	const client = useMemoryClient();
	return useSyncExternalStore(client.subscribe, client.getSnapshot);
}

/** 픽스처를 바꾸는 함수(임시 다리). 바꾼 뒤 쿼리 캐시를 무효로 한다. */
export function useUpdateFixtures(): (change: (prev: Fixtures) => Fixtures) => void {
	const client = useMemoryClient();
	const queryClient = useQueryClient();
	return useCallback(
		(change) => {
			client.updateSnapshot(change);
			void queryClient.invalidateQueries();
		},
		[client, queryClient],
	);
}
