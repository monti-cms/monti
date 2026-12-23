import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query";
import { useMemo, useRef } from "react";
import { dedupeById, type MoreFailure, moreFailure } from "../model/listing.ts";

interface Batch<T> {
	items: readonly T[];
	total: number;
}

export interface LoadMoreState {
	/** 남은 묶음이 있는지. */
	hasMore: boolean;
	/** 지금까지 불러온 수. */
	loaded: number;
	loading: boolean;
	/** 목록을 다시 읽거나 조건을 바꾸는 중이거나, 다음 묶음을 못 불러와 저절로 부르지 않는다. */
	paused: boolean;
	/** 다음 묶음을 못 불러왔다. 앞서 불러온 것은 그대로 있다. */
	failed: boolean;
	load: () => void;
}

/** 이어 불러온 묶음들을 목록 하나로 본다. `scope`는 조회 조건 전체다. `failed`는 목록 자체를 못 읽은 것이고, 다음 묶음만 못 읽은 것은 `more.failed`다. */
export function useBatches<T extends { id: string }>(
	query: UseInfiniteQueryResult<InfiniteData<Batch<T>>>,
	scope: string,
): { items: readonly T[]; total: number; failed: boolean; more: LoadMoreState } {
	const pages = query.data?.pages;
	const items = useMemo(() => dedupeById((pages ?? []).flatMap((page) => page.items)), [pages]);
	const failure = useRef<MoreFailure | null>(null);
	failure.current = moreFailure(failure.current, {
		scope,
		pages: pages?.length,
		hasMore: query.hasNextPage,
		error: query.error,
		nextFailed: query.isFetchNextPageError,
	});
	const moreFailed = failure.current !== null;
	return {
		items,
		total: pages?.at(-1)?.total ?? 0,
		failed: query.isError && !moreFailed,
		more: {
			hasMore: query.hasNextPage,
			loaded: items.length,
			loading: query.isFetchingNextPage,
			paused: query.isFetching || query.isPlaceholderData || moreFailed,
			failed: moreFailed,
			load: () => void query.fetchNextPage({ cancelRefetch: false }),
		},
	};
}
