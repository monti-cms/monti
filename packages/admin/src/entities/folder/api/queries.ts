import { queryOptions } from "@tanstack/react-query";
import type { AdminClient } from "../../../shared/api/client.ts";

// 폴더의 쿼리 키와 읽기. 범위(`scope`)는 컬렉션 이름이거나 `"media"`다.

export const folderQueries = {
	all: ["folders"] as const,
	/** 범위 하나의 폴더 전부. */
	list: (client: AdminClient, scope: string) =>
		queryOptions({
			queryKey: [...folderQueries.all, "list", scope] as const,
			queryFn: () => client.folders.list({ scope }),
		}),
};
