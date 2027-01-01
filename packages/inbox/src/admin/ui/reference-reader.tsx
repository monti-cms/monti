import { type AdminPluginApi, ReadingDoc, type ReadingDocProps } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { Banner, Button, Icon, ItemLink, Skeleton, Tooltip } from "@monti-cms/ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpRight, Check, Copy, ExternalLink, Unlink } from "lucide-react";
import { copyTextOf } from "../model/insert.ts";
import { memoOf } from "../model/link.ts";
import type { InboxDetail, InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath, safeUrl, siteOf } from "./item-text.ts";
import { itemOptions } from "./queries.ts";
import { useFlashFlag } from "./reference-card.tsx";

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

/** 패널 안에서 조각 하나를 전문 읽기(`ReadingDoc`)로 본다. 도구 줄은 1줄(넣기 + 아이콘 전용 복사 · 원본 · 해제)이다. */
export function ReferenceReader({
	item,
	unlinking,
	onInsert,
	onCopy,
	onUnlink,
}: {
	item: InboxListItem;
	unlinking: boolean;
	onInsert: (detail: InboxDetail) => boolean;
	onCopy: (detail: InboxDetail) => Promise<boolean>;
	onUnlink: () => void;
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
	const heading = data.title || data.link?.title;
	const source = safeUrl(data.link?.url);
	const copyable = copyTextOf(data) !== "";
	return (
		<div className="flex flex-col gap-3">
			{heading || (data.link && source) ? (
				<div className="flex flex-col gap-1">
					{heading ? <h3 className="m-0 break-words text-type-heading">{heading}</h3> : null}
					{data.link && source ? (
						<ItemLink href={source} target="_blank" rel="noopener noreferrer">
							<span className="inline-flex items-center gap-1 text-type-caption">
								<span className="truncate">{siteOf(data.link)}</span>
								<Icon icon={ArrowUpRight} size="sm" soft />
							</span>
						</ItemLink>
					) : null}
				</div>
			) : null}
			<div className="flex items-center justify-between gap-1">
				<Button
					variant="secondary"
					size="xs"
					onClick={() => {
						if (onInsert(data)) inserted.flash();
					}}
				>
					<Icon icon={inserted.active ? Check : ArrowDownToLine} size="sm" />
					{inserted.active ? m.inserted : m.insertToBody}
				</Button>
				<div className="flex shrink-0 items-center gap-0.5">
					{copyable ? (
						<Tooltip label={copied.active ? m.copied : m.copy}>
							<Button
								variant="quiet"
								size="xs"
								iconOnly
								aria-label={copied.active ? m.copied : m.copy}
								onClick={() =>
									void onCopy(data).then((ok) => {
										if (ok) copied.flash();
									})
								}
							>
								<Icon icon={copied.active ? Check : Copy} size="sm" />
							</Button>
						</Tooltip>
					) : null}
					<Tooltip label={m.openItem}>
						<Button
							variant="quiet"
							size="xs"
							iconOnly
							aria-label={m.openItem}
							onClick={() => api.navigate(itemPath(data.id))}
						>
							<Icon icon={ExternalLink} size="sm" />
						</Button>
					</Tooltip>
					<Tooltip label={m.unlink}>
						<Button variant="quiet" size="xs" iconOnly aria-label={m.unlink} loading={unlinking} onClick={onUnlink}>
							{unlinking ? null : <Icon icon={Unlink} size="sm" />}
						</Button>
					</Tooltip>
				</div>
			</div>
			{data.body && data.body.blocks.length > 0 ? (
				<ReadingDoc doc={data.body} media={media} idPrefix={`inbox-${data.id}-`} />
			) : null}
			{/* 본문이 주소뿐이면 읽을 것이 없으므로 원문의 설명을 함께 보인다. */}
			{data.link?.description && memoOf(data) === null && !data.preview_media_id ? (
				<p className="m-0 text-ink-soft text-type-body">{data.link.description}</p>
			) : null}
		</div>
	);
}
