import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query";
import { useMemo, useRef } from "react";
import { dedupeById } from "../model/listing.ts";

interface Batch<T> {
	items: readonly T[];
	total: number;
}

export interface LoadMoreState {
	/** 남은 묶음이 있는지. */
	hasMore: boolean;
	loading: boolean;
	/** 목록을 다시 읽거나 조건을 바꾸는 중이라 저절로 부르지 않는다. */
	paused: boolean;
	/** 다음 묶음을 못 불러왔다. 앞서 불러온 것은 그대로 있다. */
	failed: boolean;
	load: () => void;
}

/** 이어 불러온 묶음들을 목록 하나로 본다. `failed`는 목록 자체를 못 읽은 것이고, 다음 묶음만 못 읽은 것은 `more.failed`다. */
export function useBatches<T extends { id: string }>(
	query: UseInfiniteQueryResult<InfiniteData<Batch<T>>>,
): { items: readonly T[]; total: number; failed: boolean; more: LoadMoreState } {
	const pages = query.data?.pages;
	const items = useMemo(() => dedupeById((pages ?? []).flatMap((page) => page.items)), [pages]);
	// 다음 묶음의 오류는 목록을 다시 읽는 동안에도 남아 있다. 그때 목록 전체의 오류로 보지 않게 어느 오류였는지 기억한다.
	const moreError = useRef<unknown>(null);
	if (query.isFetchNextPageError) moreError.current = query.error;
	const isMoreError = query.isError && query.error === moreError.current;
	return {
		items,
		total: pages?.at(-1)?.total ?? 0,
		failed: query.isError && !isMoreError,
		more: {
			hasMore: query.hasNextPage,
			loading: query.isFetchingNextPage,
			paused: query.isFetching || query.isPlaceholderData,
			failed: isMoreError,
			load: () => void query.fetchNextPage({ cancelRefetch: false }),
		},
	};
}
