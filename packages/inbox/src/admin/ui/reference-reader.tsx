import { type AdminPluginApi, ReadingDoc, type ReadingDocProps } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { Banner, Button, Icon, Skeleton, ToggleButton, Tooltip } from "@monti-cms/ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, Check, Copy } from "lucide-react";
import { copyTextOf } from "../model/insert.ts";
import { memoOf } from "../model/link.ts";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { SourceStrip } from "./link-strip.tsx";
import { itemOptions } from "./queries.ts";
import { ReferenceMenu } from "./reference-menu.tsx";
import { useCopyItem, useFlashFlag } from "./use-copy-item.ts";
import type { Linking } from "./use-linking.ts";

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

/** 읽는 동안 패널 바닥에 서는 한 줄: 왼쪽 `본문에 넣기`, 오른쪽 `사용함` 켜고 끄기 · `복사` · `⋯`. 조각을 읽기 전에는 넣거나 복사할 수 없다. */
export function ReferenceReaderFooter({
	item,
	linking: { pending, isUsed, insert, setUsed },
	onUnlink,
}: {
	item: InboxListItem;
	linking: Linking;
	onUnlink: () => void;
}) {
	const { api, m } = useInboxUi();
	const inserted = useFlashFlag();
	const { copied, copy } = useCopyItem(item);
	const { data } = useQuery(itemOptions(api, item.id));
	const busy = pending !== undefined;
	const used = isUsed(item);
	const copyLabel = copied ? m.copied : m.copy;
	return (
		<div className="flex items-center justify-between gap-2">
			<Button
				variant="secondary"
				size="sm"
				loading={pending?.kind === "insert"}
				disabled={!data || busy}
				onClick={() =>
					void insert(item).then((ok) => {
						if (ok) inserted.flash();
					})
				}
			>
				{pending?.kind === "insert" ? null : <Icon icon={inserted.active ? Check : ArrowDownToLine} size="sm" />}
				{inserted.active ? m.inserted : m.insertToBody}
			</Button>
			<div className="flex shrink-0 items-center gap-0.5">
				<Tooltip label={used ? m.unmarkUsed : m.markUsed} keepOnClick>
					<ToggleButton
						size="sm"
						iconOnly
						pressed={used}
						aria-label={m.markUsed}
						disabled={busy}
						onClick={() => void setUsed(item, !used)}
					>
						<Icon icon={Check} size="sm" />
					</ToggleButton>
				</Tooltip>
				<Tooltip label={copyLabel} keepOnClick>
					<Button
						variant="quiet"
						size="sm"
						iconOnly
						aria-label={copyLabel}
						disabled={!data || copyTextOf(data) === ""}
						onClick={copy}
					>
						<Icon icon={copied ? Check : Copy} size="sm" />
					</Button>
				</Tooltip>
				<ReferenceMenu item={item} size="sm" disabled={busy} onUnlink={onUnlink} />
			</div>
		</div>
	);
}
