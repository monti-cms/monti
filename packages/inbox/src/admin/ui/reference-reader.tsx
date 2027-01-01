import { type AdminPluginApi, ReadingDoc, type ReadingDocProps } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { Banner, Button, Icon, Skeleton, Tooltip } from "@monti-cms/ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, Check, Copy, ExternalLink, Unlink } from "lucide-react";
import { copyTextOf } from "../model/insert.ts";
import { memoOf } from "../model/link.ts";
import type { InboxDetail, InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath } from "./item-text.ts";
import { SourceStrip } from "./link-strip.tsx";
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

/** 패널 안에서 조각 하나를 읽는 본문: 글(`ReadingDoc`)과, 링크가 있으면 그 아래 원문 띠. 이름은 패널의 머리에 선다. */
export function ReferenceReader({ item }: { item: InboxListItem }) {
	const { api, m } = useInboxUi();
	const { data, isError, refetch } = useQuery(itemOptions(api, item.id));
	const media = useBodyMedia(api, data?.body ?? undefined);
	if (!data) {
		if (!isError) return <Skeleton height="line" motion="delayed" />;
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
	return (
		<>
			{data.body && data.body.blocks.length > 0 ? (
				<ReadingDoc compact doc={data.body} media={media} idPrefix={`inbox-${data.id}-`} />
			) : null}
			{/* 본문이 주소뿐이면 읽을 것이 없으므로 원문의 설명을 함께 보인다. */}
			{data.link?.description && memoOf(data) === null && !data.preview_media_id ? (
				<p className="wrap-anywhere m-0 break-keep text-ink-soft text-type-body">{data.link.description}</p>
			) : null}
			{data.link ? <SourceStrip link={data.link} /> : null}
		</>
	);
}

/** 읽는 동안 패널 바닥에 서는 한 줄: 왼쪽 `본문에 넣기`, 오른쪽 `복사` · `원본 열기` · `연결 해제`. 조각을 읽기 전에는 넣거나 복사할 수 없다. */
export function ReferenceReaderFooter({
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
	const { data } = useQuery(itemOptions(api, item.id));
	const copyLabel = copied.active ? m.copied : m.copy;
	return (
		<div className="flex items-center justify-between gap-2">
			<Button
				variant="secondary"
				size="sm"
				disabled={!data}
				onClick={() => {
					if (data && onInsert(data)) inserted.flash();
				}}
			>
				<Icon icon={inserted.active ? Check : ArrowDownToLine} size="sm" />
				{inserted.active ? m.inserted : m.insertToBody}
			</Button>
			<div className="flex shrink-0 items-center gap-0.5">
				<Tooltip label={copyLabel}>
					<Button
						variant="quiet"
						size="sm"
						iconOnly
						aria-label={copyLabel}
						disabled={!data || copyTextOf(data) === ""}
						onClick={() =>
							data &&
							void onCopy(data).then((ok) => {
								if (ok) copied.flash();
							})
						}
					>
						<Icon icon={copied.active ? Check : Copy} size="sm" />
					</Button>
				</Tooltip>
				<Tooltip label={m.openItem}>
					<Button
						variant="quiet"
						size="sm"
						iconOnly
						aria-label={m.openItem}
						onClick={() => api.navigate(itemPath(item.id))}
					>
						<Icon icon={ExternalLink} size="sm" />
					</Button>
				</Tooltip>
				<Tooltip label={m.unlink}>
					<Button variant="quiet" size="sm" iconOnly aria-label={m.unlink} loading={unlinking} onClick={onUnlink}>
						{unlinking ? null : <Icon icon={Unlink} size="sm" />}
					</Button>
				</Tooltip>
			</div>
		</div>
	);
}
