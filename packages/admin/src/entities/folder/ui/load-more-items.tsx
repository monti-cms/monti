import { LoadMore } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { LoadMoreState } from "./use-batches.ts";

/** 글 목록 · 미디어 · 미디어 피커 끝의 이어 불러오기. 남은 묶음이 없으면 서지 않는다. */
export function LoadMoreItems({ more }: { more: LoadMoreState }) {
	const m = useMessages();
	if (!more.hasMore) return null;
	return (
		<LoadMore
			label={m.list.loadMore}
			retryLabel={m.list.retry}
			loading={more.loading}
			paused={more.paused}
			loaded={more.loaded}
			error={
				more.failure === "refresh"
					? m.list.refreshErrorTitle
					: more.failure === "next"
						? m.list.loadMoreError
						: undefined
			}
			onLoadMore={more.load}
		/>
	);
}
