import { BlockBarPlace, BlockBox, FloatingBar, ItemLink, Thumbnail } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath, nameOf, safeUrl, siteOf } from "./item-text.ts";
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

/** 카드의 글: 사이트 · 이름 · 발췌 · 태그. 글이 없는 그림은 이름만 화면 읽기에 남긴다. */
function CardText(card: CardProps) {
	const { m } = useInboxUi();
	const { link, excerpt, tags, title, preview_media_id } = card.item;
	const name = nameOf(card.item, m);
	const heading = title || link?.title;
	const more = heading ? excerpt || link?.description : undefined;
	if (preview_media_id && !heading && !excerpt && !link && tags.length === 0) {
		return (
			<CardLink {...card}>
				<span className="sr-only">{name}</span>
			</CardLink>
		);
	}
	return (
		<span className="flex w-full min-w-0 flex-col gap-1.5 p-4 text-left">
			{link ? <span className="truncate text-type-caption">{siteOf(link)}</span> : null}
			<CardLink {...card}>
				<span className={`whitespace-normal break-words ${heading ? "line-clamp-3" : "line-clamp-8 font-normal"}`}>
					{name}
				</span>
			</CardLink>
			{more ? <span className="line-clamp-4 break-words text-type-menu">{more}</span> : null}
			{tags.length > 0 ? (
				<span className="truncate text-type-caption">{tags.map((tag) => `#${tag}`).join(" ")}</span>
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
	// 그림이 없는 카드는 첫 줄이 오른쪽 위까지 차므로 아래쪽에 세운다.
	const placement = item.preview_media_id || image ? "inset-top-right" : "inset-bottom-right";
	return (
		<article className="group/card">
			<BlockBox pointable selected={order > 0} corner="control">
				<Thumbnail size="preview">
					<span className="flex w-full min-w-0 flex-col">
						{item.preview_media_id ? (
							<MediaImage id={item.preview_media_id} />
						) : image ? (
							<img src={image} alt="" loading="lazy" draggable={false} className="block h-auto w-full" />
						) : null}
						<CardText {...card} />
					</span>
				</Thumbnail>
				{order > 0 ? (
					<BlockBarPlace placement={placement}>
						<PickOrder order={order} />
					</BlockBarPlace>
				) : null}
				{picks.picking ? null : (
					<div className="opacity-0 transition-opacity focus-within:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100">
						<BlockBarPlace placement={placement}>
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
