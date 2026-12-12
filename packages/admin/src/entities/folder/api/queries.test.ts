import { describe, expect, it } from "vitest";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../../../shared/api/provider.tsx";
import { folderQueries } from "./queries.ts";

describe("폴더 쿼리", () => {
	it("범위마다 따로 된 키로 그 범위의 폴더만 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		const media = await queryClient.fetchQuery(folderQueries.list(client, "media"));
		expect(media.length).toBeGreaterThan(0);
		expect(media.every((folder) => folder.scope === "media")).toBe(true);
		await queryClient.fetchQuery(folderQueries.list(client, "posts"));
		const keys = queryClient
			.getQueryCache()
			.findAll({ queryKey: folderQueries.all })
			.map((query) => query.queryKey);
		expect(keys).toEqual([
			["folders", "list", "media"],
			["folders", "list", "posts"],
		]);
	});
});
