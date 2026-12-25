import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { clearProtectedQueries, sessionQueries, signOut } from "./queries.ts";

describe("sessionQueries", () => {
	it("세션 캐시를 유지하다가 무효화 뒤에 최신 로그인 상태를 다시 읽는다", async () => {
		const client = createMemoryClient({ signedIn: false });
		const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } } });
		const before = await queryClient.fetchQuery(sessionQueries.current(client));
		expect(before.admin).toBeNull();

		const admin = client.getSnapshot().admin;
		await client.session.create({ email: admin.email, password: "secret" });
		const cached = await queryClient.fetchQuery(sessionQueries.current(client));
		expect(cached.admin).toBeNull();

		await queryClient.invalidateQueries({ queryKey: sessionQueries.all });
		const after = await queryClient.fetchQuery(sessionQueries.current(client));
		expect(after.admin).toEqual(admin);
	});

	it("signOut 성공 시 세션 캐시를 null로 바꾸고 clearProtectedQueries는 비활성 보호 캐시만 지운다", async () => {
		const client = createMemoryClient({ signedIn: true });
		const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } } });
		await queryClient.fetchQuery(sessionQueries.current(client));
		queryClient.setQueryData(["config"], { name: "Monti" });

		await signOut(client, queryClient);
		expect(queryClient.getQueryData(sessionQueries.currentKey)).toEqual({ admin: null });
		expect((await client.session.get({ token: "" })).admin).toBeNull();

		clearProtectedQueries(queryClient);
		expect(queryClient.getQueryData(sessionQueries.currentKey)).toEqual({ admin: null });
		expect(queryClient.getQueryData(["config"])).toBeUndefined();
	});

	it("signOut 요청이 실패하면 세션 캐시를 유지한다", async () => {
		const base = createMemoryClient({ signedIn: true });
		const failingClient = {
			...base,
			session: {
				...base.session,
				delete: () => Promise.reject(new AdminClientError("INTERNAL_ERROR", "boom")),
			},
		};
		const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } } });
		const initial = await queryClient.fetchQuery(sessionQueries.current(failingClient));

		await expect(signOut(failingClient, queryClient)).rejects.toThrow("boom");
		expect(queryClient.getQueryData(sessionQueries.currentKey)).toEqual(initial);
	});
});
