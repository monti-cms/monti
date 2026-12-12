import { queryOptions } from "@tanstack/react-query";
import type { EntryListInput } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";

// 글의 쿼리 키와 읽기. 키는 `["entries", ...]`로 시작하므로 `entryQueries.all`로 한 번에 무효로 할 수 있다.

export const entryQueries = {
	all: ["entries"] as const,
	/** 조건에 맞는 글 한 페이지와 전체 수. */
	list: (client: AdminClient, input: EntryListInput = {}) =>
		queryOptions({
			queryKey: [...entryQueries.all, "list", input] as const,
			queryFn: () => client.entries.list(input),
		}),
	/** 편집할 글 하나의 작업본. */
	detail: (client: AdminClient, id: string) =>
		queryOptions({
			queryKey: [...entryQueries.all, "detail", id] as const,
			queryFn: () => client.entries.get({ id, status: "draft" }),
		}),
};
