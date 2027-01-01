import { type AdminPluginApi, type AdminPluginContext, ReadingDoc, type ReadingDocProps } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { Banner, Button, FloatingPanel, Icon, ItemLink, LoadMore, SearchInput, Skeleton } from "@monti-cms/ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowLeft, ArrowUpRight, Check, Copy, ExternalLink, Plus } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { blocksForInsert, copyTextOf } from "../model/insert.ts";
import { codeOf, type InboxDetail, type InboxListItem, inboxOf, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath, nameOf, safeUrl, siteOf } from "./item-text.ts";
import { itemOptions, useInboxSearch, useLinkedItems } from "./queries.ts";
import { ReferenceCard, UnlinkButton, useFlashFlag } from "./reference-card.tsx";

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

/** 패널 안에서 조각 하나를 전문 읽기(`ReadingDoc`)로 본다. 편집기를 떠나지 않고 참고·삽입·복사한다. */
function ReferenceReader({
	item,
	onInsert,
	onCopy,
}: {
	item: InboxListItem;
	onInsert: (detail: InboxDetail) => boolean;
	onCopy: (detail: InboxDetail) => Promise<void>;
}) {
	const { api, m } = useInboxUi();
	const inserted = useFlashFlag();
	const copied = useFlashFlag();
	const { data, isError, refetch } = useQuery(itemOptions(api, item.id));
	const media = useBodyMedia(api, data?.body ?? undefined);
	if (isError) {
		return (
			<Banner tone="error">
				<span className="flex items-center justify-between gap-2">
					<span>{m.detailError}</span>
					<Button size="xs" onClick={() => void refetch()}>
						{m.retry}
					</Button>
				</span>
			</Banner>
		);
	}
	if (!data) return <Skeleton height="line" motion="delayed" />;
	const source = safeUrl(data.link?.url);
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-col gap-1">
				<h3 className="m-0 text-type-heading">{nameOf(item, m)}</h3>
				{data.link && source ? (
					<ItemLink href={source} target="_blank" rel="noopener noreferrer">
						<span className="inline-flex items-center gap-1 text-type-caption">
							<span className="truncate">{siteOf(data.link)}</span>
							<Icon icon={ArrowUpRight} size="sm" soft />
						</span>
					</ItemLink>
				) : null}
			</div>
			<div className="flex flex-wrap items-center gap-1.5">
				<Button
					size="xs"
					onClick={() => {
						if (onInsert(data)) inserted.flash();
					}}
				>
					<Icon icon={inserted.active ? Check : ArrowDownToLine} size="sm" />
					{inserted.active ? m.inserted : m.insertToBody}
				</Button>
				<Button
					variant="quiet"
					size="xs"
					onClick={() =>
						void onCopy(data).then(() => {
							copied.flash();
						})
					}
				>
					<Icon icon={copied.active ? Check : Copy} size="sm" />
					{copied.active ? m.copied : m.copy}
				</Button>
				<Button variant="quiet" size="xs" onClick={() => api.navigate(itemPath(data.id))}>
					<Icon icon={ExternalLink} size="sm" />
					{m.openItem}
				</Button>
			</div>
			{data.body && data.body.blocks.length > 0 ? (
				<ReadingDoc doc={data.body} media={media} idPrefix={`inbox-${data.id}-`} />
			) : data.link?.description ? (
				<p className="m-0 text-ink-soft text-type-body">{data.link.description}</p>
			) : null}
		</div>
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
			<div role="status" aria-label={m.loading} className="flex flex-col gap-3">
				<Skeleton height="control" motion="delayed" />
				<Skeleton height="control" motion="delayed" />
			</div>
		);
	}
	if (items.length === 0) return <p className="m-0 text-ink-soft text-type-menu">{empty}</p>;
	return <ul className="m-0 flex list-none flex-col gap-3 p-0">{items.map(children)}</ul>;
}

/** 글을 쓰면서 꺼내 보는 `자료` 데스크(`frame: "none"`): 단일 헤더 · 참고 카드 · 패널 내 전문 읽기 · 본문에 넣기 · 찾기. */
export function ReferencesPopup({ context, onClose }: { context: AdminPluginContext; onClose: () => void }) {
	const { api, m } = useInboxUi();
	const [mode, setMode] = useState<"list" | "find">("list");
	const [reading, setReading] = useState<InboxListItem | null>(null);
	const [search, setSearch] = useState("");
	const { pending, error, setLinked } = useLinking(context);
	const linked = useLinkedItems(api, context);
	const found = useInboxSearch(api, search);
	const linkedIds = new Set(linked.data?.items.map((item) => item.id));
	const candidates = found.query.data ? found.items.filter((item) => !linkedIds.has(item.id)) : undefined;

	const insertDetail = (detail: InboxDetail) => api.insertBodyBlocks(blocksForInsert(detail));
	const insertItem = async (item: InboxListItem): Promise<boolean> => {
		try {
			const detail = await inboxOf(api).get({ id: item.id });
			return insertDetail(detail);
		} catch {
			return false;
		}
	};
	const copyText = async (text: string) => {
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			// 권한이 없는 환경에서는 조용히 무시한다.
		}
	};

	const isSubView = reading !== null || mode === "find";
	const total = linked.data?.total ?? 0;
	const title = isSubView ? (
		<Button
			variant="quiet"
			size="sm"
			aria-label={m.backToRefs}
			onClick={() => {
				setReading(null);
				setMode("list");
			}}
		>
			<Icon icon={ArrowLeft} size="sm" />
			{m.references}
		</Button>
	) : (
		m.referencesCount(total)
	);

	return (
		<FloatingPanel
			surface="floating"
			height="fill"
			title={title}
			closeLabel={m.close}
			onClose={onClose}
			headerActions={
				!isSubView ? (
					<Button variant="quiet" size="sm" onClick={() => setMode("find")}>
						<Icon icon={Plus} size="sm" />
						{m.find}
					</Button>
				) : undefined
			}
		>
			<div className="flex flex-col gap-3">
				{error ? <Banner tone="error">{error}</Banner> : null}
				{reading ? (
					<ReferenceReader item={reading} onInsert={insertDetail} onCopy={(detail) => copyText(copyTextOf(detail))} />
				) : mode === "find" ? (
					<>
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
									<ReferenceCard
										item={item}
										trailing={
											<Button
												size="xs"
												aria-label={m.linkItem(nameOf(item, m))}
												loading={pending === item.id}
												disabled={pending !== undefined}
												onClick={() => void setLinked(item, true)}
											>
												{m.link}
											</Button>
										}
									/>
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
					</>
				) : (
					<Results
						items={linked.data?.items}
						isPending={linked.isPending}
						isError={linked.isError}
						onRetry={() => void linked.refetch()}
						empty={m.noLinked}
					>
						{(item) => (
							<li key={item.id}>
								<ReferenceCard
									item={item}
									onRead={setReading}
									onInsert={insertItem}
									onCopy={(target) => copyText(copyTextOf(target))}
									trailing={
										<UnlinkButton
											item={item}
											loading={pending === item.id}
											disabled={pending !== undefined}
											onClick={() => void setLinked(item, false)}
										/>
									}
								/>
							</li>
						)}
					</Results>
				)}
			</div>
		</FloatingPanel>
	);
}
