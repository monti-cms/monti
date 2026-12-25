import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { sessionQueries } from "./queries.ts";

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
});
