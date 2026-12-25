import { queryOptions } from "@tanstack/react-query";
import type { AdminClient } from "../../../shared/api/client.ts";

// 휴지통의 쿼리 키와 읽기. 목록·미디어·편집기에서 휴지통으로 옮기거나 되돌린 뒤 `trashQueries.all`로 무효화한다.

export const trashQueries = {
	all: ["trash"] as const,
	/** 휴지통의 최상위 항목 전부(최신순). */
	list: (client: AdminClient) =>
		queryOptions({
			queryKey: [...trashQueries.all, "list"] as const,
			queryFn: () => client.trash.list({}),
		}),
};
