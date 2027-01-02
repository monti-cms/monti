import { QueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo, useRef } from "react";
import { type AdminCall, adminCallOf, isAbortError, normalizeAdminError, observeAdminCall } from "./call.ts";
import { type AdminClient, AdminClientError } from "./client.ts";
import type { UploadTransport } from "./upload-transport.ts";

// 앱이 화면에 클라이언트·통합 호출기(`AdminCall`)·파일 전송기를 건네는 자리. 화면은 `useAdminClient`로,
// 플러그인 API는 `useAdminCall`로 같은 어댑터와 `UNAUTHORIZED` 감지를 공유한다.

interface AdminClientContextValue {
	client: AdminClient;
	call: AdminCall;
	transport: UploadTransport;
}

const AdminClientContext = createContext<AdminClientContextValue | null>(null);

/** `session`을 제외한 보호 API 호출에서 오류를 정규화하고 `UNAUTHORIZED`를 감지하면 콜백을 알리는 얇은 래퍼. */
function withUnauthorizedObserver(client: AdminClient, onUnauthorized?: () => void): AdminClient {
	const cache = new Map<PropertyKey, unknown>();
	return new Proxy(client, {
		get(target, prop, receiver) {
			if (cache.has(prop)) return cache.get(prop);
			const resource = Reflect.get(target, prop, receiver);
			if (typeof resource !== "object" || resource === null) return resource;
			const wrapped = new Proxy(resource as object, {
				get(resTarget, method, resReceiver) {
					const fn = Reflect.get(resTarget, method, resReceiver);
					if (typeof fn !== "function") return fn;
					return (...args: unknown[]) =>
						Promise.resolve()
							.then(() => (fn as (...a: unknown[]) => unknown).apply(resTarget, args))
							.catch((raw: unknown) => {
								if (isAbortError(raw)) throw raw;
								const error = normalizeAdminError(raw);
								if (prop !== "session" && error instanceof AdminClientError && error.code === "UNAUTHORIZED") {
									onUnauthorized?.();
								}
								throw error;
							});
				},
			});
			cache.set(prop, wrapped);
			return wrapped;
		},
	});
}

/** HTTP 연결의 조회는 일시적인 내부 오류만 한 번 다시 읽는다. 메모리 데모와 시험에서는 일부러 낸 실패를 바로 보인다. */
export function createAdminQueryClient(source: "http" | "memory" = "memory"): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: {
				// 첫 재시도까지의 기본 지연은 1초다. 조회별 retry 및 retryDelay 설정은 TanStack Query가 그대로 적용한다.
				retry:
					source === "http"
						? (count, error) => count === 0 && error instanceof AdminClientError && error.code === "INTERNAL_ERROR"
						: false,
			},
		},
	});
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
	const value = useMemo<AdminClientContextValue>(() => {
		const rawCall = adminCallOf(client);
		const onAuthError = observeUnauthorized ? () => onUnauthorizedRef.current?.() : undefined;
		return {
			client: observeUnauthorized ? withUnauthorizedObserver(client, onAuthError) : client,
			call: observeAdminCall(rawCall, onAuthError),
			transport,
		};
	}, [client, observeUnauthorized, transport]);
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

/** 앱이 건넨 클라이언트 · 호출 계층 · 전송기 한 벌. 공급자 밖(단독 상태 줄 스토리 등)에서는 `null`이다. */
export function useOptionalAdminConnection(): AdminClientContextValue | null {
	return useContext(AdminClientContext);
}

/** 클라이언트와 함께 건넨 파일 전송기. `AdminClientProvider` 안에서만 쓴다. */
export function useUploadTransport(): UploadTransport {
	return useAdminContext().transport;
}
