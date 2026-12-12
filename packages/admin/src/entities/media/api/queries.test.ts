import { describe, expect, it } from "vitest";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../../../shared/api/provider.tsx";
import { mediaQueries } from "./queries.ts";

describe("미디어 쿼리", () => {
	it("파일 목록과 파일 하나를 `media` 키 아래에서 읽는다", async () => {
		const client = createMemoryClient();
		const queryClient = createAdminQueryClient();
		const list = await queryClient.fetchQuery(mediaQueries.list(client, { kind: "image" }));
		const first = list.items[0];
		if (first === undefined) throw new Error("기본 시나리오에 그림 파일이 있어야 한다");
		expect(list.items.every((file) => file.mime_type.startsWith("image/"))).toBe(true);
		const detail = await queryClient.fetchQuery(mediaQueries.detail(client, first.id));
		expect(detail.id).toBe(first.id);
		expect(queryClient.getQueryCache().findAll({ queryKey: mediaQueries.all })).toHaveLength(2);
	});
});
