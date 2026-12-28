import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useContext, useMemo } from "react";
import { type AdminCall, observeAdminCall } from "../../../shared/api/call.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useOptionalAdminCall } from "../../../shared/api/provider.tsx";
import { useLanguage } from "../../../shared/i18n/i18n.tsx";
import { type AdminAddress, AdminAddressContext } from "../../../shared/lib/admin-address.ts";
import {
	checkPluginResourceName,
	invalidateKeyOf,
	isPluginDestination,
	isReservedPluginProp,
	isValidPluginActionName,
} from "../model/api-guard.ts";
import type { AdminPluginApi, PluginCallOptions, PluginInvalidateScope, PluginResource } from "../model/types.ts";
import { rejectReplaceEntry, useEntryReplacer } from "./entry-replacer.tsx";

// 플러그인 UI에 건네는 안전한 데이터 · 이동 API: 인증 리소스·잘못된 이름·예약 속성·관리자 밖의 주소를 차단하고 오류를 정규화한다.

const NO_CALL: AdminCall = async ({ resource, action }) => {
	throw new AdminClientError("NOT_FOUND", `클라이언트 없이 작업을 호출할 수 없다: ${resource}.${action}`);
};

/** 라우터 없이 만든 API의 주소. 자리를 그대로 적고, 옮기지는 않는다. */
const NO_ROUTER: AdminAddress = { hrefOf: (path) => path, navigate: () => {} };

/** `AdminCall`과 `QueryClient`로 플러그인용 `AdminPluginApi`를 만든다. 화면 쪽 값(표시 언어 · 열린 편집기 · 라우터)은 따로 준다. */
export function createPluginApi(
	call: AdminCall,
	queryClient: QueryClient,
	{
		language = "ko",
		replaceEntry = rejectReplaceEntry,
		address = NO_ROUTER,
	}: Partial<Pick<AdminPluginApi, "language" | "replaceEntry">> & { address?: AdminAddress } = {},
): AdminPluginApi {
	const safeCall = observeAdminCall(call);
	return {
		language,
		replaceEntry,
		href: (to) => address.hrefOf(isPluginDestination(to) ? to : "/"),
		navigate: (to, options) => {
			if (isPluginDestination(to)) address.navigate(to, options);
		},
		resource<T extends object = Record<string, (input?: unknown) => Promise<unknown>>>(
			name: string,
		): PluginResource<T> {
			const status = checkPluginResourceName(name);
			if (status === "forbidden") {
				throw new AdminClientError("FORBIDDEN", `플러그인은 "${name}" 리소스에 접근할 수 없다`);
			}
			if (status === "invalid") {
				throw new AdminClientError("BAD_REQUEST", `올바르지 않은 리소스 이름이다: ${name}`);
			}
			return new Proxy(Object.create(null), {
				get(_target, prop: string | symbol) {
					if (isReservedPluginProp(prop)) return undefined;
					if (!isValidPluginActionName(prop)) {
						return async () => {
							throw new AdminClientError("BAD_REQUEST", `올바르지 않은 작업 이름이다: ${prop}`);
						};
					}
					return (input?: unknown, options?: PluginCallOptions) =>
						safeCall({ resource: name, action: prop }, input, options);
				},
			}) as PluginResource<T>;
		},
		async invalidate(...scopes: readonly PluginInvalidateScope[]): Promise<void> {
			const keys = scopes.flatMap((scope) => {
				const key = invalidateKeyOf(scope);
				return key === null ? [] : [key];
			});
			await Promise.all(
				keys.map((queryKey) =>
					queryClient.invalidateQueries({
						queryKey,
						predicate: (query) => query.queryKey[0] !== "session",
					}),
				),
			);
		},
	};
}

/** 현재 앱의 `AdminCall`과 `QueryClient`, 라우터에 연결된 안정적인 `AdminPluginApi`. */
export function usePluginApi(): AdminPluginApi {
	const call = useOptionalAdminCall() ?? NO_CALL;
	const queryClient = useQueryClient();
	const language = useLanguage();
	const replacer = useEntryReplacer();
	const address = useContext(AdminAddressContext) ?? undefined;
	return useMemo(
		() =>
			createPluginApi(call, queryClient, {
				language,
				replaceEntry: (write) => (replacer?.current ?? rejectReplaceEntry)(write),
				address,
			}),
		[call, queryClient, language, replacer, address],
	);
}
