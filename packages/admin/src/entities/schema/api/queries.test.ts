import { describe, expect, it } from "vitest";
import { fixturesOf } from "../../../fixtures/scenarios.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../../../shared/api/provider.tsx";
import { configQueries, schemaQueries, templateQueries } from "./queries.ts";

describe("스키마 · 설정 · 템플릿 쿼리", () => {
	it("스키마와 사이트 설정을 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		expect(await queryClient.fetchQuery(schemaQueries.get(client))).toEqual(fixturesOf("default").schema);
		expect(await queryClient.fetchQuery(configQueries.get(client))).toEqual({
			name: fixturesOf("default").siteName,
			dev: true,
			storage: {},
		});
	});

	it("템플릿은 전부, 또는 컬렉션 하나의 것만 서로 다른 키로 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		const all = await queryClient.fetchQuery(templateQueries.list(client));
		const posts = await queryClient.fetchQuery(templateQueries.list(client, "posts"));
		expect(all.length).toBeGreaterThanOrEqual(posts.length);
		expect(posts.every((template) => template.collection === "posts")).toBe(true);
		expect(templateQueries.list(client).queryKey).toEqual(["templates", "list", null]);
		expect(templateQueries.list(client, "posts").queryKey).toEqual(["templates", "list", "posts"]);
	});

	it("설정을 바꾼 뒤 `all` 키로 무효로 하면 새 이름을 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		await queryClient.fetchQuery(configQueries.get(client));
		await client.config.update({ name: "새 사이트" });
		await queryClient.invalidateQueries({ queryKey: configQueries.all });
		expect(await queryClient.fetchQuery(configQueries.get(client))).toEqual({
			name: "새 사이트",
			dev: true,
			storage: {},
		});
	});
});
