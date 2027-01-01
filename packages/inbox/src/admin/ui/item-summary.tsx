import { ItemLink, Thumbnail } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf, safeUrl, siteOf } from "./item-text.ts";
import { MediaImage } from "./media-image.tsx";

/** 좁은 팝업의 조각 하나: 이름 · 발췌 · 원문과, 아래 줄의 단추들. */
export function ItemSummary({
	item,
	short = false,
	children,
}: {
	item: InboxListItem;
	/** 본문을 펼쳐 발췌가 되풀이되면 감춘다. */
	short?: boolean;
	children: ReactNode;
}) {
	const { m } = useInboxUi();
	const { link, excerpt, preview_media_id } = item;
	const name = nameOf(item, m);
	const text = excerpt || link?.description;
	const source = safeUrl(link?.url);
	return (
		<div className="flex min-w-0 flex-col gap-1">
			<div className="flex min-w-0 items-center gap-2">
				{preview_media_id ? (
					<Thumbnail>
						<MediaImage id={preview_media_id} cover />
					</Thumbnail>
				) : null}
				<span className="min-w-0 flex-1 truncate font-semibold text-type-control">{name}</span>
			</div>
			{text && text !== name && !short ? (
				<p className="m-0 line-clamp-3 break-words text-ink-soft text-type-menu">{text}</p>
			) : null}
			<div className="flex items-center gap-1">
				<span className="min-w-0 flex-1 truncate text-ink-soft text-type-label">
					{link && source ? (
						<ItemLink tone="nav" href={source} target="_blank" rel="noopener noreferrer">
							{siteOf(link)}
						</ItemLink>
					) : null}
				</span>
				{children}
			</div>
		</div>
	);
}
