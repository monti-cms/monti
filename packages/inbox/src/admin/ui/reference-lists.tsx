import { Banner, Button, Divider, ExcerptList, Icon, LoadMore, SearchInput, Skeleton } from "@monti-cms/ui";
import { ChevronDown, ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import { useInboxSearch, type useLinkedItems } from "./queries.ts";
import { LinkedRow, ReferenceRow } from "./reference-row.tsx";
import type { Linking } from "./use-linking.ts";

/** 조각 목록을 읽지 못했거나 읽는 중이거나 비었을 때의 자리. 조각이 있으면 `children`에 넘긴다. */
function Results({
	items,
	isPending,
	isError,
	onRetry,
	empty,
	children,
}: {
	items: readonly InboxListItem[] | undefined;
	isPending: boolean;
	isError: boolean;
	onRetry: () => void;
	empty: string;
	children: (items: readonly InboxListItem[]) => ReactNode;
}) {
	const { m } = useInboxUi();
	if (isError && (!items || items.length === 0)) {
		return (
			<Banner tone="error">
				<span className="flex items-center justify-between gap-2">
					<span>{m.listError}</span>
					<Button size="xs" onClick={onRetry}>
						{m.retry}
					</Button>
				</span>
			</Banner>
		);
	}
	if (isPending || items === undefined) {
		return (
			<div role="status" aria-label={m.loading} className="flex flex-col gap-3 p-2">
				<Skeleton height="control" motion="delayed" />
				<Skeleton height="control" motion="delayed" />
			</div>
		);
	}
	if (items.length === 0) return <p className="m-0 p-2 text-ink-soft text-type-menu">{empty}</p>;
	return children(items);
}

/** 지금 글에 연결한 자료: 남은 것이 위에, 다 쓴 것은 접을 수 있는 `사용함` 아래에 모인다. */
export function LinkedReferences({
	query,
	linking,
	usedOpen,
	onToggleUsed,
	onOpen,
}: {
	query: ReturnType<typeof useLinkedItems>;
	linking: Linking;
	usedOpen: boolean;
	onToggleUsed: () => void;
	onOpen: (item: InboxListItem) => void;
}) {
	const { m } = useInboxUi();
	const row = (item: InboxListItem) => <LinkedRow key={item.id} item={item} linking={linking} onOpen={onOpen} />;
	return (
		<Results
			items={query.data?.items}
			isPending={query.isPending}
			isError={query.isError}
			onRetry={() => void query.refetch()}
			empty={m.noLinked}
		>
			{(items) => {
				const used = items.filter(linking.isUsed);
				const left = items.filter((item) => !linking.isUsed(item));
				return (
					<>
						{left.length > 0 ? <ExcerptList label={m.references}>{left.map(row)}</ExcerptList> : null}
						{left.length > 0 && used.length > 0 ? <Divider /> : null}
						{used.length > 0 ? (
							<div className="flex flex-col items-start gap-1">
								<Button variant="quiet" size="xs" aria-expanded={usedOpen} onClick={onToggleUsed}>
									<Icon icon={usedOpen ? ChevronDown : ChevronRight} size="sm" />
									{m.usedCount(used.length)}
								</Button>
								{usedOpen ? (
									<div className="w-full min-w-0">
										<ExcerptList label={m.used}>{used.map(row)}</ExcerptList>
									</div>
								) : null}
							</div>
						) : null}
					</>
				);
			}}
		</Results>
	);
}

/** `찾기`: 인박스 전체에서 아직 연결하지 않은 조각을 찾아 지금 글에 잇는다. */
export function FindReferences({
	linked,
	linking: { pending, setLinked },
}: {
	linked: readonly InboxListItem[] | undefined;
	linking: Linking;
}) {
	const { api, m } = useInboxUi();
	const [search, setSearch] = useState("");
	const { query, items } = useInboxSearch(api, search);
	const linkedIds = new Set(linked?.map((item) => item.id));
	const candidates = query.data ? items.filter((item) => !linkedIds.has(item.id)) : undefined;
	return (
		<>
			<SearchInput value={search} onValueChange={setSearch} placeholder={m.search} clearLabel={m.clear} />
			<Results
				items={candidates}
				isPending={query.isPending}
				isError={query.isError}
				onRetry={() => void query.refetch()}
				empty={m.noResult}
			>
				{(found) => (
					<ExcerptList label={m.find}>
						{found.map((item) => (
							<ReferenceRow
								key={item.id}
								item={item}
								trailing={
									<Button
										size="xs"
										aria-label={m.linkItem(nameOf(item, m))}
										loading={pending?.id === item.id}
										disabled={pending !== undefined}
										onClick={() => void setLinked(item, true)}
									>
										{m.link}
									</Button>
								}
							/>
						))}
					</ExcerptList>
				)}
			</Results>
			{query.hasNextPage ? (
				<LoadMore
					label={m.loadMore}
					retryLabel={m.retry}
					loading={query.isFetchingNextPage}
					paused={query.isFetching}
					error={query.isFetchNextPageError ? m.listError : undefined}
					loaded={items.length}
					onLoadMore={() => void query.fetchNextPage()}
				/>
			) : null}
		</>
	);
}
