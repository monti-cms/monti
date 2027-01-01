import { Banner, Button, Divider, EmptyState, ExcerptList, Icon, LoadMore, SearchInput, Skeleton } from "@monti-cms/ui";
import { ChevronDown, ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import { splitByUse } from "../model/references.ts";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import { type References, useInboxSearch } from "./queries.ts";
import { LinkedRow, ReferenceRow } from "./reference-row.tsx";
import type { Linking } from "./use-linking.ts";
import { useRowFocus } from "./use-row-focus.ts";

/** 하지 못한 일과, 같은 줄의 `다시 시도`. */
export function RetryBanner({
	message,
	retrying = false,
	onRetry,
}: {
	message: string;
	retrying?: boolean;
	onRetry: () => void;
}) {
	const { m } = useInboxUi();
	return (
		<Banner tone="error">
			<span className="flex items-center justify-between gap-2">
				<span>{message}</span>
				<Button size="xs" loading={retrying} onClick={onRetry}>
					{m.retry}
				</Button>
			</span>
		</Banner>
	);
}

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
	empty: ReactNode;
	children: (items: readonly InboxListItem[]) => ReactNode;
}) {
	const { m } = useInboxUi();
	if (isError && (!items || items.length === 0)) {
		return <RetryBanner message={m.listError} onRetry={onRetry} />;
	}
	if (isPending || items === undefined) {
		return (
			<div role="status" aria-label={m.loading} className="flex flex-col gap-3 p-2">
				<Skeleton height="control" motion="delayed" />
				<Skeleton height="control" motion="delayed" />
			</div>
		);
	}
	if (items.length === 0) return empty;
	return children(items);
}

/** 목록 끝의 이어 불러오기. 더 없으면 세우지 않는다. */
function MorePages({ query, loaded }: { query: References["query"]; loaded: number }) {
	const { m } = useInboxUi();
	if (!query.hasNextPage) return null;
	return (
		<LoadMore
			label={m.loadMore}
			retryLabel={m.retry}
			loading={query.isFetchingNextPage}
			paused={query.isFetching}
			error={query.isFetchNextPageError ? m.listError : undefined}
			loaded={loaded}
			onLoadMore={() => void query.fetchNextPage()}
		/>
	);
}

/** 지금 글에 연결한 자료: 남은 것이 위에, 다 쓴 것은 접을 수 있는 `사용함` 아래에 모인다. */
export function LinkedReferences({
	references,
	linking,
	usedOpen,
	onToggleUsed,
	onOpen,
	onFind,
}: {
	references: References;
	linking: Linking;
	usedOpen: boolean;
	onToggleUsed: () => void;
	onOpen: (item: InboxListItem) => void;
	onFind: () => void;
}) {
	const { m } = useInboxUi();
	const { query, items } = references;
	const { left, used } = splitByUse(items ?? [], linking.target);
	const { ref, keepFocus } = useRowFocus([left, used], linking);
	const row = (item: InboxListItem) => <LinkedRow key={item.id} item={item} linking={keepFocus} onOpen={onOpen} />;
	return (
		<div ref={ref} className="flex flex-auto flex-col gap-3">
			<Results
				items={items}
				isPending={query.isPending}
				isError={query.isError}
				onRetry={() => void query.refetch()}
				empty={
					<div className="flex flex-auto items-center justify-center">
						<EmptyState title={m.noLinked} action={<Button onClick={onFind}>{m.linkReferences}</Button>} />
					</div>
				}
			>
				{() => (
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
				)}
			</Results>
			<MorePages query={query} loaded={items?.length ?? 0} />
		</div>
	);
}

/** `찾기`: 인박스 전체에서 아직 연결하지 않은 조각을 찾아 지금 글에 잇는다. */
export function FindReferences({
	isLinked,
	linking: { doing, busy, setLinked },
}: {
	isLinked: (item: InboxListItem) => boolean;
	linking: Linking;
}) {
	const { api, m } = useInboxUi();
	const [search, setSearch] = useState("");
	const { query, items } = useInboxSearch(api, search);
	const candidates = query.data ? items.filter((item) => !isLinked(item)) : undefined;
	return (
		<>
			<SearchInput value={search} onValueChange={setSearch} placeholder={m.search} clearLabel={m.clear} />
			<Results
				items={candidates}
				isPending={query.isPending}
				isError={query.isError}
				onRetry={() => void query.refetch()}
				// 읽은 것이 모두 이미 연결한 조각이면 다음 묶음에 있을 수 있다.
				empty={query.hasNextPage ? null : <p className="m-0 p-2 text-ink-soft text-type-menu">{m.noResult}</p>}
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
										loading={doing?.id === item.id}
										disabled={busy}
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
			<MorePages query={query} loaded={items.length} />
		</>
	);
}
