import { BlockBarPlace, BlockBox, Checkbox, ContextMenu, FloatingBar, ItemLink } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { InboxListItem } from "./client.ts";
import { TrayMark } from "./draft-tray.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import { ItemMenuItems } from "./item-menu.tsx";
import { isFallbackName, itemPath, nameOf, safeUrl, siteOf } from "./item-text.ts";
import { SourceButton } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { MediaImage } from "./media-image.tsx";
import { useDraftTray } from "./use-draft-tray.ts";

type CardProps = Omit<ItemsViewProps, "items"> & { item: InboxListItem };

/** 카드를 덮는 이름 링크. 카드 어디를 눌러도 이 링크를 누른 것이다. */
function CardLink({
	item,
	picks,
	onOpen,
	tone = "strong",
	children,
}: CardProps & { tone?: "strong" | "soft"; children: ReactNode }) {
	const { api } = useInboxUi();
	return (
		<ItemLink
			fit="cover"
			tone={tone}
			href={api.href(itemPath(item.id))}
			draggable={false}
			onClick={(event) => activateItem(event, item, { picks, onOpen })}
		>
			{children}
		</ItemLink>
	);
}

/** 카드 맨 아래 한 줄: 태그와, 초안 바구니에 담은 조각이면 그 표시. 둘 다 없으면 줄도 없다. */
function CardFoot({ item: { id, tags } }: { item: InboxListItem }) {
	const { has } = useDraftTray();
	if (tags.length === 0 && !has(id)) return null;
	return (
		<span className="flex w-full min-w-0 items-center justify-between gap-2 text-left text-ink-soft text-type-caption">
			<span className="min-w-0 truncate">{tags.map((tag) => `#${tag}`).join(" ")}</span>
			<TrayMark id={id} />
		</span>
	);
}

/** 카드의 글: 사이트 · 이름 · 발췌 · 태그. 글이 없는 그림은 대체 이름을 화면 읽기에만 남긴다. */
function CardText(card: CardProps) {
	const { m } = useInboxUi();
	const { item } = card;
	const { link, excerpt, title, preview_media_id } = item;
	const name = nameOf(item, m);
	const heading = title || link?.title;
	const more = heading ? excerpt || link?.description : undefined;
	const fallback = isFallbackName(item);
	// 제목·글·링크가 없는 이미지 카드는 그림 아래에 불필요한 `이미지` 글자를 그리지 않는다.
	if (preview_media_id && !heading && !excerpt && !link) {
		return (
			<>
				<CardLink {...card}>
					<span className="sr-only">{name}</span>
				</CardLink>
				<span className="flex p-3 empty:hidden">
					<CardFoot item={item} />
				</span>
			</>
		);
	}
	return (
		<span className="flex w-full min-w-0 flex-col gap-1.5 p-3 text-left">
			{link ? <span className="truncate pe-8 text-ink-soft text-type-caption">{siteOf(link)}</span> : null}
			<CardLink {...card} tone={fallback ? "soft" : "strong"}>
				<span
					className={`whitespace-normal break-words ${
						fallback ? "" : heading ? "line-clamp-3" : "line-clamp-8 font-normal"
					}`}
				>
					{name}
				</span>
			</CardLink>
			{more ? <span className="line-clamp-4 break-words text-ink-soft text-type-menu">{more}</span> : null}
			<CardFoot item={item} />
		</span>
	);
}

/** 모은 것이 그대로 보이는 카드. 호버 · 선택 시 카드 안 좌상단(`start-2 top-2`)에 둥근 체크박스가 겹쳐 선다. */
export function ScrapCard(card: CardProps) {
	const { item, picks, menuActions, menuDisabled } = card;
	const { m } = useInboxUi();
	const picked = picks.ids.includes(item.id);
	const image = safeUrl(item.link?.image);
	const source = safeUrl(item.link?.url);
	const name = nameOf(item, m);
	const box = (
		<BlockBox surface="fill" pointable selected={picked} corner="block">
			<span className="flex w-full min-w-0 flex-col">
				{item.preview_media_id ? (
					<MediaImage id={item.preview_media_id} />
				) : image ? (
					<img src={image} alt="" loading="lazy" draggable={false} className="block h-auto w-full" />
				) : null}
				<CardText {...card} />
			</span>
			<span
				className={`absolute start-2 top-2 z-10 transition-opacity ${
					picked || picks.picking
						? "opacity-100"
						: "opacity-0 focus-within:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100"
				}`}
			>
				<Checkbox
					variant="badge"
					checked={picked}
					disabled={picks.locked}
					aria-label={m.selectItem(name)}
					onClick={(event) => event.stopPropagation()}
					onCheckedChange={() => picks.toggle(item)}
				/>
			</span>
			{source && !picks.picking ? (
				<div className="opacity-0 transition-opacity focus-within:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100">
					<BlockBarPlace placement="inset-top-right">
						<FloatingBar label={m.openSource}>
							<SourceButton item={item} />
						</FloatingBar>
					</BlockBarPlace>
				</div>
			) : null}
		</BlockBox>
	);
	return (
		<article className="group/card">
			{menuActions ? (
				<ContextMenu disabled={menuDisabled} trigger={box}>
					<ItemMenuItems item={item} kind="context" actions={menuActions} />
				</ContextMenu>
			) : (
				box
			)}
		</article>
	);
}
