import { Icon, ItemLink, Thumbnail } from "@monti-cms/ui";
import { Paperclip } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { isFallbackName, isFileLike, itemPath, nameOf, safeUrl, siteOf } from "./item-text.ts";
import { MediaImage } from "./media-image.tsx";

/** 좁은 팝업의 조각 하나: 원본으로 가는 이름 · 발췌 · 원문 링크와 단추들. */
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
	const { api, m } = useInboxUi();
	const { link, excerpt, preview_media_id } = item;
	const name = nameOf(item, m);
	const text = excerpt || link?.description;
	const source = safeUrl(link?.url);
	const fallback = isFallbackName(item);
	const fileLike = isFileLike(item);
	const to = itemPath(item.id);
	const openItem = (event: MouseEvent) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
		event.preventDefault();
		api.navigate(to);
	};
	return (
		<div className="flex min-w-0 flex-col gap-1">
			<div className="flex min-w-0 items-center gap-2">
				{preview_media_id ? (
					<Thumbnail>
						<MediaImage id={preview_media_id} cover />
					</Thumbnail>
				) : fileLike ? (
					<Thumbnail>
						<Icon icon={Paperclip} size="sm" />
					</Thumbnail>
				) : null}
				<span className={`min-w-0 flex-1 truncate text-type-control ${fallback ? "font-normal text-ink-soft" : ""}`}>
					<ItemLink href={api.href(to)} onClick={openItem}>
						{name}
					</ItemLink>
				</span>
				{link && source ? null : <span className="flex shrink-0 items-center gap-1">{children}</span>}
			</div>
			{text && text !== name && !short ? (
				<p className="m-0 line-clamp-3 break-words text-ink-soft text-type-menu">{text}</p>
			) : null}
			{link && source ? (
				<div className="flex items-center gap-1">
					<span className="min-w-0 flex-1 truncate text-ink-soft text-type-label">
						<ItemLink tone="nav" href={source} target="_blank" rel="noopener noreferrer">
							{siteOf(link)}
						</ItemLink>
					</span>
					{children}
				</div>
			) : null}
		</div>
	);
}
