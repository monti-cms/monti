import { FloatingPanel, LoadErrorBanner, LoadMore, PopupList, PopupListItem } from "@monti-cms/ui";
import { formatTime, useLanguage, useMessages } from "./language.tsx";
import type { RevisionItem, useRevisionList } from "./use-revision-list.ts";

/** 오른쪽 이력 목록(최신순). 고른 줄의 글이 왼쪽 도화지에 펼쳐진다. */
export function RevisionListPanel({
	list: { items, query },
	selected,
	disabled,
	onSelect,
}: {
	list: ReturnType<typeof useRevisionList>;
	selected: RevisionItem | undefined;
	/** 복원하거나 지우는 동안에는 다른 이력으로 옮기지 않는다. */
	disabled: boolean;
	onSelect: (id: string) => void;
}) {
	const m = useMessages();
	const language = useLanguage();
	return (
		<FloatingPanel width="sm" title={m.title}>
			{query.isRefetchError ? (
				<LoadErrorBanner
					title={m.listRefreshError}
					retryLabel={m.retry}
					retrying={query.isFetching}
					onRetry={() => void query.refetch()}
				/>
			) : null}
			<PopupList label={m.title}>
				{items.map((item, index) => (
					<PopupListItem
						key={item.id}
						label={<span className="tabular-nums">{formatTime(item.created_at, language)}</span>}
						tag={index === 0 ? m.latest : undefined}
						detail={`v${item.version} · ${item.slug}`}
						selected={item.id === selected?.id}
						disabled={disabled}
						onClick={() => onSelect(item.id)}
					/>
				))}
			</PopupList>
			{query.hasNextPage ? (
				<LoadMore
					label={m.loadMore}
					retryLabel={m.retry}
					loading={query.isFetchingNextPage}
					paused={query.isFetching || query.isRefetchError}
					error={query.isFetchNextPageError ? m.listError : undefined}
					loaded={items.length}
					onLoadMore={() => void query.fetchNextPage()}
				/>
			) : null}
		</FloatingPanel>
	);
}
