import { BlockBarPlace, BlockBox, FloatingBar, Icon, ItemLink } from "@monti-cms/ui";
import { Paperclip } from "lucide-react";
import type { ReactNode } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { isFallbackName, isFileLike, itemPath, nameOf, safeUrl, siteOf } from "./item-text.ts";
import { ItemTools, PickOrder } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { MediaImage } from "./media-image.tsx";

type CardProps = Omit<ItemsViewProps, "items"> & { item: InboxListItem };

/** 카드를 덮는 이름 링크. 카드 어디를 눌러도 이 링크를 누른 것이다. */
function CardLink({ item, picks, onOpen, children }: CardProps & { children: ReactNode }) {
	const { api } = useInboxUi();
	return (
		<ItemLink
			fit="cover"
			href={api.href(itemPath(item.id))}
			draggable={false}
			onClick={(event) => activateItem(event, item, { picks, onOpen })}
		>
			{children}
		</ItemLink>
	);
}

/** 카드의 글: 사이트 · 이름 · 발췌 · 태그. 글이 없는 그림은 대체 이름을 화면 읽기에만 남긴다. */
function CardText(card: CardProps) {
	const { m } = useInboxUi();
	const { link, excerpt, tags, title, preview_media_id } = card.item;
	const name = nameOf(card.item, m);
	const heading = title || link?.title;
	const more = heading ? excerpt || link?.description : undefined;
	const fallback = isFallbackName(card.item);
	const fileLike = isFileLike(card.item);
	// 제목·글·링크가 없는 이미지 카드는 그림 아래에 불필요한 `이미지` 글자를 그리지 않는다.
	if (preview_media_id && !heading && !excerpt && !link) {
		return (
			<>
				<CardLink {...card}>
					<span className="sr-only">{name}</span>
				</CardLink>
				{tags.length > 0 ? (
					<span className="block w-full min-w-0 truncate px-3.5 py-2.5 text-left text-ink-soft text-type-caption">
						{tags.map((tag) => `#${tag}`).join(" ")}
					</span>
				) : null}
			</>
		);
	}
	return (
		<span className="flex w-full min-w-0 flex-col gap-1.5 p-4 text-left">
			{link ? <span className="truncate pe-10 text-ink-soft text-type-caption">{siteOf(link)}</span> : null}
			<CardLink {...card}>
				<span
					className={`flex items-center gap-1.5 whitespace-normal break-words ${link ? "" : "pe-10"} ${
						fallback ? "font-normal text-ink-soft" : heading ? "line-clamp-3" : "line-clamp-8 font-normal"
					}`}
				>
					{fileLike ? <Icon icon={Paperclip} size="sm" soft /> : null}
					<span className="min-w-0">{name}</span>
				</span>
			</CardLink>
			{more ? <span className="line-clamp-4 break-words text-ink-soft text-type-menu">{more}</span> : null}
			{tags.length > 0 ? (
				<span className="truncate text-ink-soft text-type-caption">{tags.map((tag) => `#${tag}`).join(" ")}</span>
			) : null}
		</span>
	);
}

/** 모은 것이 그대로 보이는 카드: 그림은 가득, 링크는 사이트와 요약, 메모는 글. 높이는 내용만큼이다. */
export function ScrapCard(card: CardProps) {
	const { item, picks } = card;
	const { m } = useInboxUi();
	const order = picks.ids.indexOf(item.id) + 1;
	const image = safeUrl(item.link?.image);
	return (
		<article className="group/card">
			<BlockBox surface="fill" pointable selected={order > 0} corner="block">
				<span className="flex w-full min-w-0 flex-col">
					{item.preview_media_id ? (
						<MediaImage id={item.preview_media_id} />
					) : image ? (
						<img src={image} alt="" loading="lazy" draggable={false} className="block h-auto w-full" />
					) : null}
					<CardText {...card} />
				</span>
				{order > 0 ? (
					<BlockBarPlace placement="inset-top-right">
						<PickOrder order={order} />
					</BlockBarPlace>
				) : null}
				{picks.picking ? null : (
					<div className="opacity-0 transition-opacity focus-within:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100">
						<BlockBarPlace placement="inset-top-right">
							<FloatingBar label={m.tools(nameOf(item, m))}>
								<ItemTools item={item} onPick={() => picks.toggle(item)} />
							</FloatingBar>
						</BlockBarPlace>
					</div>
				)}
			</BlockBox>
		</article>
	);
}
