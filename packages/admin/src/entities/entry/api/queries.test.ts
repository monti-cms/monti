import { describe, expect, it } from "vitest";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../../../shared/api/provider.tsx";
import { entryQueries } from "./queries.ts";

describe("글 쿼리", () => {
	it("목록과 작업본을 클라이언트에서 읽고 `entries` 키 아래에 둔다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		const list = await queryClient.fetchQuery(
			entryQueries.list(client, { collection: "posts", draft: true, limit: 1 }),
		);
		const first = list.items[0];
		if (first === undefined) throw new Error("기본 시나리오에 글이 있어야 한다");
		expect(list.total).toBeGreaterThan(1);
		expect(await queryClient.fetchQuery(entryQueries.detail(client, first.id))).toEqual(first);
		const keys = queryClient
			.getQueryCache()
			.findAll({ queryKey: entryQueries.all })
			.map((query) => query.queryKey);
		expect(keys).toEqual([
			["entries", "list", { collection: "posts", draft: true, limit: 1 }],
			["entries", "detail", first.id],
		]);
	});

	it("`all` 키로 무효로 하면 바뀐 글을 다시 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		const list = await queryClient.fetchQuery(entryQueries.list(client, { draft: true }));
		const first = list.items[0];
		if (first === undefined) throw new Error("기본 시나리오에 글이 있어야 한다");
		await client.entries.update({ id: first.id, fields: { title: "바꾼 제목" } });
		await queryClient.invalidateQueries({ queryKey: entryQueries.all });
		const again = await queryClient.fetchQuery(entryQueries.list(client, { draft: true }));
		expect(again.items[0]?.fields.title).toBe("바꾼 제목");
	});

	it("번역 상태와 개수를 읽고, 원문을 고친 뒤 `all` 키로 무효로 하면 작업본과 함께 다시 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		const entry = client.getSnapshot().entries.find((item) => item.locales.en !== undefined);
		if (entry === undefined) throw new Error("기본 시나리오에 영어가 있는 글이 있어야 한다");
		const { id } = entry;
		await client.translationStatus.update({ id, locale: "en", fields: { title: true } });
		const status = entryQueries.translationStatus(client, id, "en");
		const counts = entryQueries.translationCounts(client, id);
		const detail = entryQueries.detail(client, id);
		const read = async () => ({
			title: (await queryClient.fetchQuery(detail)).fields.title,
			status: (await queryClient.fetchQuery(status)).fields.title?.status,
			outdated: (await queryClient.fetchQuery(counts)).find((row) => row.locale === "en")?.outdated_count,
		});
		expect(await read()).toEqual({ title: entry.fields.title, status: "seen", outdated: 0 });
		await client.entries.update({ id, fields: { ...entry.fields, title: "바꾼 제목" } });
		await queryClient.invalidateQueries({ queryKey: entryQueries.all });
		expect(await read()).toEqual({ title: "바꾼 제목", status: "outdated", outdated: 1 });
	});

	it("읽기가 실패하면 클라이언트의 오류 코드가 쿼리 오류로 남는다", async () => {
		const client = createMemoryClient({ failOn: { "entries.get": "NOT_FOUND" } });
		const queryClient = createAdminQueryClient();
		await expect(queryClient.fetchQuery(entryQueries.detail(client, "아무거나"))).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		expect(queryClient.getQueryState(entryQueries.detail(client, "아무거나").queryKey)?.status).toBe("error");
	});
});
