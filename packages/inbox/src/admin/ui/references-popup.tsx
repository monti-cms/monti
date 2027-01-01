import type { AdminPluginContext } from "@monti-cms/admin";
import {
	Banner,
	Button,
	FloatingPanel,
	Icon,
	LoadMore,
	ScrollArea,
	SearchInput,
	Skeleton,
	Tooltip,
} from "@monti-cms/ui";
import { ArrowLeft, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { blocksForInsert, copyTextOf } from "../model/insert.ts";
import { codeOf, type InboxDetail, type InboxListItem, inboxOf, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import { useInboxSearch, useLinkedItems } from "./queries.ts";
import { ReferenceCard, UnlinkButton, useNarrowPanel } from "./reference-card.tsx";
import { ReferenceReader } from "./reference-reader.tsx";

/** 조각과 지금 글의 연결을 바꾼다. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
function useLinking({ collection = "", entryId = "" }: AdminPluginContext) {
	const { api, m } = useInboxUi();
	const [pending, setPending] = useState<string>();
	const [error, setError] = useState<string>();
	const running = useRef(false);
	const setLinked = async (item: InboxListItem, linked: boolean): Promise<boolean> => {
		if (running.current) return false;
		running.current = true;
		setPending(item.id);
		setError(undefined);
		const others = item.entries.filter((link) => link.entry_id !== entryId || link.collection !== collection);
		let ok = false;
		try {
			await updateItem(api, {
				id: item.id,
				entries: linked ? [...others, { collection, entry_id: entryId }] : others,
				expected_updated_at: item.updated_at,
			});
			ok = true;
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
		return ok;
	};
	return { pending, error, setLinked };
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

/** 글을 쓰면서 꺼내 보는 `자료` 데스크(`frame: "none"`): 단일 헤더 · 균일 여백(`p-4`) · 참고 카드 · 패널 내 전문 읽기. */
export function ReferencesPopup({ context, onClose }: { context: AdminPluginContext; onClose: () => void }) {
	const { api, m } = useInboxUi();
	const narrow = useNarrowPanel();
	const [collapsed, setCollapsed] = useState(false);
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
			return insertDetail(await inboxOf(api).get({ id: item.id }));
		} catch {
			return false;
		}
	};
	const copyText = async (text: string): Promise<boolean> => {
		if (!text) return false;
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			return false;
		}
	};
	const copyItem = async (item: InboxListItem): Promise<boolean> => {
		try {
			return await copyText(copyTextOf(await inboxOf(api).get({ id: item.id })));
		} catch {
			return false;
		}
	};

	const isSubView = !collapsed && (reading !== null || mode === "find");
	const total = linked.data?.total ?? 0;

	return (
		<FloatingPanel
			surface="floating"
			width={narrow ? "sm" : "md"}
			height={collapsed ? "auto" : "fill"}
			scroll="none"
			leadingAction={
				isSubView ? (
					<Tooltip label={m.backToRefs}>
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							aria-label={m.backToRefs}
							onClick={() => {
								setReading(null);
								setMode("list");
							}}
						>
							<Icon icon={ArrowLeft} size="sm" />
						</Button>
					</Tooltip>
				) : undefined
			}
			title={isSubView ? (reading ? m.detail : m.find) : m.referencesCount(total)}
			closeLabel={m.close}
			onClose={onClose}
			headerActions={
				<>
					{!collapsed && !isSubView ? (
						<Button variant="quiet" size="sm" onClick={() => setMode("find")}>
							<Icon icon={Plus} size="sm" />
							{m.find}
						</Button>
					) : null}
					<Tooltip label={collapsed ? m.expandPanel : m.foldPanel}>
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							aria-label={collapsed ? m.expandPanel : m.foldPanel}
							onClick={() => setCollapsed((was) => !was)}
						>
							<Icon icon={collapsed ? ChevronUp : ChevronDown} size="sm" />
						</Button>
					</Tooltip>
				</>
			}
		>
			{collapsed ? null : (
				<ScrollArea>
					<div className="flex flex-col gap-3 p-4">
						{error ? <Banner tone="error">{error}</Banner> : null}
						{reading ? (
							<ReferenceReader
								item={reading}
								unlinking={pending === reading.id}
								onInsert={insertDetail}
								onCopy={(detail) => copyText(copyTextOf(detail))}
								onUnlink={() =>
									void setLinked(reading, false).then((ok) => {
										if (ok) setReading(null);
									})
								}
							/>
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
											onCopy={copyItem}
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
				</ScrollArea>
			)}
		</FloatingPanel>
	);
}
