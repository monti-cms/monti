import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { trashQueries } from "./queries.ts";

describe("trashQueries", () => {
	it("휴지통 목록 캐시를 유지하다가 무효화 뒤에 새 항목을 다시 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } } });
		const before = await queryClient.fetchQuery(trashQueries.list(client));
		expect(before.length).toBeGreaterThan(0);

		await client.trash.delete({ id: before[0].id });
		const cached = await queryClient.fetchQuery(trashQueries.list(client));
		expect(cached.length).toBe(before.length);

		await queryClient.invalidateQueries({ queryKey: trashQueries.all });
		const after = await queryClient.fetchQuery(trashQueries.list(client));
		expect(after.length).toBe(before.length - 1);
	});
});
