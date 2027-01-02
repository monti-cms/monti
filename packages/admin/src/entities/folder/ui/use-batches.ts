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
	/** 목록을 다시 읽거나 조건을 바꾸는 중이거나, 읽기에 실패해 저절로 부르지 않는다. */
	paused: boolean;
	/** 목록 자체 재조회 실패와 다음 묶음 실패를 구분한다. 다시 시도는 실패한 읽기를 부른다. */
	failure: "refresh" | "next" | null;
	load: () => void;
}

/** 이어 불러온 묶음들을 목록 하나로 본다. `scope`는 조회 조건 전체다. `failed`는 첫 목록 조회 실패다. 이미 읽은 뒤의 실패는 `more.failure`로 구분한다. */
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
	const failed = query.isRefetchError ? "refresh" : failure.current !== null ? "next" : null;
	return {
		items,
		total: pages?.at(-1)?.total ?? 0,
		failed: query.isLoadingError,
		more: {
			hasMore: query.hasNextPage,
			loaded: items.length,
			loading: query.isFetchingNextPage,
			paused: query.isFetching || query.isPlaceholderData || failed !== null,
			failure: failed,
			load: () =>
				failed === "refresh"
					? void query.refetch({ cancelRefetch: false })
					: void query.fetchNextPage({ cancelRefetch: false }),
		},
	};
}
