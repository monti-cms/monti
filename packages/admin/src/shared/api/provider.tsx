import { QueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo, useRef } from "react";
import { type AdminClient, AdminClientError } from "./client.ts";
import type { UploadTransport } from "./upload-transport.ts";

// 앱이 화면에 클라이언트와 파일 전송기를 건네는 자리. 화면은 `useAdminClient`로 받은 클라이언트를 쿼리(`@tanstack/react-query`)에
// 넘긴다. 화면은 지금이 데모인지 실제 서버인지 모른다.

const AdminClientContext = createContext<{ client: AdminClient; transport: UploadTransport } | null>(null);

/** `session`을 제외한 보호 API 호출에서 `UNAUTHORIZED` 오류를 감지하면 콜백을 알리는 얇은 래퍼. */
function withUnauthorizedObserver(client: AdminClient, onUnauthorized: () => void): AdminClient {
	const cache = new Map<PropertyKey, unknown>();
	return new Proxy(client, {
		get(target, prop, receiver) {
			if (prop === "session") return Reflect.get(target, prop, receiver);
			if (cache.has(prop)) return cache.get(prop);
			const resource = Reflect.get(target, prop, receiver);
			if (typeof resource !== "object" || resource === null) return resource;
			const wrapped = new Proxy(resource as object, {
				get(resTarget, method, resReceiver) {
					const fn = Reflect.get(resTarget, method, resReceiver);
					if (typeof fn !== "function") return fn;
					return (...args: unknown[]) =>
						Promise.resolve((fn as (...a: unknown[]) => unknown).apply(resTarget, args)).catch((error: unknown) => {
							if (error instanceof AdminClientError && error.code === "UNAUTHORIZED") onUnauthorized();
							throw error;
						});
				},
			});
			cache.set(prop, wrapped);
			return wrapped;
		},
	});
}

/** 앱 한 벌의 쿼리 캐시. 일부러 낸 오류가 바로 보이도록 실패한 읽기를 다시 시도하지 않는다. */
export function createAdminQueryClient(): QueryClient {
	return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

export function AdminClientProvider({
	client,
	transport,
	onUnauthorized,
	children,
}: {
	client: AdminClient;
	transport: UploadTransport;
	/** 보호 API(`session` 제외)가 `UNAUTHORIZED`로 실패할 때 호출된다. */
	onUnauthorized?: () => void;
	children: ReactNode;
}) {
	const onUnauthorizedRef = useRef(onUnauthorized);
	onUnauthorizedRef.current = onUnauthorized;
	const observeUnauthorized = onUnauthorized !== undefined;
	const value = useMemo(
		() => ({
			client: observeUnauthorized ? withUnauthorizedObserver(client, () => onUnauthorizedRef.current?.()) : client,
			transport,
		}),
		[client, observeUnauthorized, transport],
	);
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
