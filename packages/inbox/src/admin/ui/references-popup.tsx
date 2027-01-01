import { type AdminPluginApi, type AdminPluginContext, ReadingDoc, type ReadingDocProps } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { Banner, Button, LoadMore, SearchInput, Skeleton, Tab, TabList, TabPanel, Tabs } from "@monti-cms/ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { codeOf, type InboxListItem, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { ItemSummary } from "./item-summary.tsx";
import { nameOf } from "./item-text.ts";
import { itemOptions, useInboxSearch, useLinkedItems } from "./queries.ts";

type MediaFile = NonNullable<ReadingDocProps["media"]>[number];

function mediaIdsOf(blocks: readonly Block[]): string[] {
	return blocks.flatMap(({ attrs = {}, children = [] }) => [
		...[attrs.mediaId, ...(Array.isArray(attrs.mediaIds) ? attrs.mediaIds : [])].filter(
			(id): id is string => typeof id === "string",
		),
		...mediaIdsOf(children),
	]);
}

function useBodyMedia(api: AdminPluginApi, doc: Doc | undefined): MediaFile[] {
	const ids = doc ? [...new Set(mediaIdsOf(doc.blocks))] : [];
	return useQueries({
		queries: ids.map((id) => ({
			queryKey: ["media", "detail", id],
			queryFn: () => api.resource<{ get(input: { id: string }): Promise<MediaFile> }>("media").get({ id }),
			retry: false,
		})),
		combine: (results) => results.flatMap(({ data }) => data ?? []),
	});
}

/** 조각과 지금 글의 연결을 바꾼다. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
function useLinking({ collection = "", entryId = "" }: AdminPluginContext) {
	const { api, m } = useInboxUi();
	const [pending, setPending] = useState<string>();
	const [error, setError] = useState<string>();
	const running = useRef(false);
	const setLinked = async (item: InboxListItem, linked: boolean) => {
		if (running.current) return;
		running.current = true;
		setPending(item.id);
		setError(undefined);
		const others = item.entries.filter((link) => link.entry_id !== entryId || link.collection !== collection);
		try {
			await updateItem(api, {
				id: item.id,
				entries: linked ? [...others, { collection, entry_id: entryId }] : others,
				expected_updated_at: item.updated_at,
			});
		} catch (failure) {
			setError(codeOf(failure) === "CONFLICT" ? m.conflict : m.linkError);
		} finally {
			// 새 수정 시각이 목록에 반영된 뒤에 단추를 풀어 바로 다시 눌러도 가짜 충돌이 나지 않게 한다.
			try {
				await api.invalidate("inbox");
			} finally {
				running.current = false;
				setPending(undefined);
			}
		}
	};
	return { pending, error, setLinked };
}

/** 펼친 조각의 본문. 글을 쓰면서 가벼운 읽기 본문(`ReadingDoc`)으로 바로 읽는다. */
function ItemBody({ id }: { id: string }) {
	const { api, m } = useInboxUi();
	const { data, isError } = useQuery(itemOptions(api, id));
	const media = useBodyMedia(api, data?.body);
	if (isError) return <Banner tone="error">{m.detailError}</Banner>;
	if (!data?.body) return <Skeleton height="line" motion="delayed" />;
	return <ReadingDoc doc={data.body} media={media} idPrefix={`inbox-${id}-`} />;
}

function LinkedItem({ item, children }: { item: InboxListItem; children: ReactNode }) {
	const { m } = useInboxUi();
	const [open, setOpen] = useState(false);
	return (
		<li className="flex flex-col gap-2">
			<ItemSummary item={item} short={open}>
				{item.has_body ? (
					<Button variant="quiet" size="xs" aria-expanded={open} onClick={() => setOpen((was) => !was)}>
						{open ? m.fold : m.read}
					</Button>
				) : null}
				{children}
			</ItemSummary>
			{open ? <ItemBody id={item.id} /> : null}
		</li>
	);
}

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
	children: (item: InboxListItem) => ReactNode;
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
			<div role="status" aria-label={m.loading}>
				<Skeleton height="control" motion="delayed" />
			</div>
		);
	}
	if (items.length === 0) return <p className="m-0 text-ink-soft text-type-menu">{empty}</p>;
	return <ul className="m-0 flex list-none flex-col gap-4 p-0">{items.map(children)}</ul>;
}

/** 글을 쓰면서 꺼내 보는 `자료`: 이 글에 연결한 조각을 읽고, 인박스에서 더 찾아 잇는다. */
export function ReferencesPopup({ context }: { context: AdminPluginContext }) {
	const { api, m } = useInboxUi();
	const [search, setSearch] = useState("");
	const { pending, error, setLinked } = useLinking(context);
	const linked = useLinkedItems(api, context);
	const found = useInboxSearch(api, search);
	const linkedIds = new Set(linked.data?.items.map((item) => item.id));
	const candidates = found.query.data ? found.items.filter((item) => !linkedIds.has(item.id)) : undefined;
	return (
		<Tabs defaultValue="linked">
			<TabList>
				<Tab value="linked" count={linked.data?.total}>
					{m.linked}
				</Tab>
				<Tab value="find">{m.find}</Tab>
			</TabList>
			{error ? <Banner tone="error">{error}</Banner> : null}
			<TabPanel value="linked">
				<Results
					items={linked.data?.items}
					isPending={linked.isPending}
					isError={linked.isError}
					onRetry={() => void linked.refetch()}
					empty={m.noLinked}
				>
					{(item) => (
						<LinkedItem key={item.id} item={item}>
							<Button
								size="xs"
								aria-label={m.unlinkItem(nameOf(item, m))}
								loading={pending === item.id}
								disabled={pending !== undefined}
								onClick={() => void setLinked(item, false)}
							>
								{m.unlink}
							</Button>
						</LinkedItem>
					)}
				</Results>
			</TabPanel>
			<TabPanel value="find">
				<div className="flex flex-col gap-4">
					<SearchInput value={search} onValueChange={setSearch} placeholder={m.search} clearLabel={m.clear} />
					<Results
						items={candidates}
						isPending={found.query.isPending}
						isError={found.query.isError}
						onRetry={() => void found.query.refetch()}
						empty={m.noResult}
					>
						{(item) => (
							<li key={item.id}>
								<ItemSummary item={item}>
									<Button
										size="xs"
										aria-label={m.linkItem(nameOf(item, m))}
										loading={pending === item.id}
										disabled={pending !== undefined}
										onClick={() => void setLinked(item, true)}
									>
										{m.link}
									</Button>
								</ItemSummary>
							</li>
						)}
					</Results>
					{found.query.hasNextPage ? (
						<LoadMore
							label={m.loadMore}
							retryLabel={m.retry}
							loading={found.query.isFetchingNextPage}
							paused={found.query.isFetching}
							error={found.query.isFetchNextPageError ? m.listError : undefined}
							loaded={found.items.length}
							onLoadMore={() => void found.query.fetchNextPage()}
						/>
					) : null}
				</div>
			</TabPanel>
		</Tabs>
	);
}
