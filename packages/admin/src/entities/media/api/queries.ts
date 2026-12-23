import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { MediaListInput } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { nextOffset } from "../../folder/model/listing.ts";

// 미디어의 쿼리 키와 읽기.

export const mediaQueries = {
	all: ["media"] as const,
	/** 조건에 맞는 파일 한 페이지와 전체 수. */
	list: (client: AdminClient, input: MediaListInput = {}) =>
		queryOptions({
			queryKey: [...mediaQueries.all, "list", input] as const,
			queryFn: () => client.media.list(input),
		}),
	/** 조건에 맞는 파일을 `limit`개씩 이어 읽은 묶음들. */
	batches: (client: AdminClient, input: MediaListInput) =>
		infiniteQueryOptions({
			queryKey: [...mediaQueries.all, "batches", input] as const,
			queryFn: ({ pageParam }) => client.media.list({ ...input, offset: pageParam }),
			initialPageParam: 0,
			getNextPageParam: (_last, batches) => nextOffset(batches),
		}),
	/** 모든 파일 상세의 키 앞부분. */
	details: ["media", "detail"] as const,
	/** 파일 하나와 그 파일을 쓰는 곳. */
	detail: (client: AdminClient, id: string) =>
		queryOptions({
			queryKey: [...mediaQueries.details, id] as const,
			queryFn: () => client.media.get({ id }),
		}),
};
