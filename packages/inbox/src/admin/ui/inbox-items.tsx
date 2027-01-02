import { isComposingKey } from "@monti-cms/admin";
import { Button, EmptyState, LoadMore, MontiMotion, ReadFailure, SearchInput, Skeleton } from "@monti-cms/ui";
import type { KeyboardEvent, ReactNode } from "react";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemsViewProps } from "./item-view.ts";
import { ListView } from "./list-view.tsx";
import { MasonryView } from "./masonry-view.tsx";
import type { useInboxList } from "./queries.ts";

/** 상단 헤더 우측 검색 전용 칸. 글 · 미디어 화면과 같은 폭과 한글 IME · Escape 지우기 규칙을 따른다. 옆 패널이 열려 자리가 좁으면 `narrow`로 줄여 머리를 한 줄로 지킨다. */
export function HeaderSearch({
	value,
	narrow = false,
	onChange,
}: {
	value: string;
	narrow?: boolean;
	onChange: (next: string) => void;
}) {
	const { m } = useInboxUi();
	const onKeyDown = (event: KeyboardEvent) => {
		if (isComposingKey(event)) {
			if (event.key === "Enter") event.preventDefault();
			return;
		}
		if (event.key === "Escape" && !event.defaultPrevented && value !== "") {
			event.stopPropagation();
			onChange("");
		}
	};
	return (
		<form
			onSubmit={(event) => event.preventDefault()}
			onKeyDown={onKeyDown}
			className={`${narrow ? "w-40" : "w-56"} min-w-40 max-w-full shrink`}
		>
			<SearchInput
				name="q"
				size="md"
				maxLength={200}
				value={value}
				onValueChange={onChange}
				placeholder={m.search}
				aria-label={m.search}
				clearLabel={m.clear}
			/>
		</form>
	);
}

function Notice({ state, title, action }: { state: "empty" | "search"; title: string; action?: ReactNode }) {
	return (
		<div role="status" className="flex flex-1 items-center justify-center py-10">
			<EmptyState illustration={<MontiMotion state={state} size="lg" />} title={title} action={action} />
		</div>
	);
}

/** 조각들과, 목록이 비었거나 읽지 못했을 때의 안내. */
export function InboxItems({
	list: { query, items },
	emptyTitle,
	onClear,
	view,
	...itemsView
}: Omit<ItemsViewProps, "items"> & {
	list: ReturnType<typeof useInboxList>;
	emptyTitle: string;
	onClear: (() => void) | undefined;
	view: "list" | "masonry";
}) {
	const { m } = useInboxUi();
	if (query.isPending) {
		return (
			<div role="status" aria-label={m.loading} className="grid h-36 grid-cols-4 gap-4">
				{["first", "second", "third", "fourth"].map((key) => (
					<Skeleton key={key} corner="control" motion="delayed" />
				))}
			</div>
		);
	}
	if (query.isLoadingError) {
		return (
			<div role="alert" className="flex flex-1 items-center justify-center py-10">
				<ReadFailure title={m.listError} retryLabel={m.retry} primary={false} onRetry={() => void query.refetch()} />
			</div>
		);
	}
	if (items.length === 0) {
		const notice = onClear ? (
			<Notice state="search" title={m.noResult} action={<Button onClick={onClear}>{m.clearFilters}</Button>} />
		) : (
			<Notice state="empty" title={emptyTitle} />
		);
		// 리스트 보기에서 필터 결과가 0건이어도 `태그` 헤더를 유지해 필터를 바로 수정할 수 있게 한다(`ListTable`과 동일).
		if (view === "list" && onClear) {
			return <ListView items={items} emptyState={notice} {...itemsView} />;
		}
		return notice;
	}
	const View = view === "list" ? ListView : MasonryView;
	return (
		<div aria-busy={query.isPlaceholderData || undefined} className="flex flex-col gap-4">
			<View items={items} {...itemsView} />
			{query.hasNextPage ? (
				<LoadMore
					label={m.loadMore}
					retryLabel={m.retry}
					loading={query.isFetchingNextPage}
					paused={query.isFetching || query.isRefetchError}
					error={query.isRefetchError ? m.refreshErrorTitle : query.isFetchNextPageError ? m.listError : undefined}
					loaded={items.length}
					onLoadMore={() =>
						query.isRefetchError ? void query.refetch({ cancelRefetch: false }) : void query.fetchNextPage()
					}
				/>
			) : null}
		</div>
	);
}
