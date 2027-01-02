interface ReadQueryState {
	isLoadingError: boolean;
	isRefetchError: boolean;
	isPending: boolean;
	refetch: () => Promise<unknown>;
}

/** 필요한 조회의 최초 실패, 재조회 실패, 불러오는 중 상태를 구분한다. 다시 시도는 실패한 읽기만 부른다. */
export function queryReadState(...queries: readonly ReadQueryState[]) {
	const initialError = queries.some((query) => query.isLoadingError);
	const pending = queries.some((query) => query.isPending);
	return {
		initialError,
		pending,
		stale: !initialError && !pending && queries.some((query) => query.isRefetchError),
		retryFailed: () =>
			void Promise.all(
				queries.filter((query) => query.isLoadingError || query.isRefetchError).map((query) => query.refetch()),
			),
	};
}
