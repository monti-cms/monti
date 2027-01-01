import { BlockBarPlace, BlockBox, Checkbox, FloatingBar, Icon, ItemLink } from "@monti-cms/ui";
import { Link2, StickyNote } from "lucide-react";
import type { ReactNode } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { isFallbackName, itemPath, nameOf, safeUrl, siteOf } from "./item-text.ts";
import { SourceButton } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { MediaImage } from "./media-image.tsx";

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

/** 이미지 없는 카드 좌상단의 고정 24px 자리: 평소엔 종류 아이콘, 호버·선택 시 둥근 체크박스로 바뀌어 첫 글자를 가리지 않는다. */
function LeadingSlot({
	item,
	picked,
	picking,
	locked,
	onToggle,
}: {
	item: InboxListItem;
	picked: boolean;
	picking: boolean;
	locked: boolean;
	onToggle: () => void;
}) {
	const { m } = useInboxUi();
	const showCheckbox = picked || picking;
	return (
		<span className="relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center">
			<span
				aria-hidden="true"
				className={`transition-opacity ${
					showCheckbox ? "opacity-0" : "opacity-100 group-focus-within/card:opacity-0 group-hover/card:opacity-0"
				}`}
			>
				<Icon icon={item.link ? Link2 : StickyNote} size="sm" soft />
			</span>
			<span
				className={`absolute inset-0 flex items-center justify-center transition-opacity ${
					showCheckbox
						? "opacity-100"
						: "opacity-0 focus-within:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100"
				}`}
			>
				<Checkbox
					variant="badge"
					checked={picked}
					disabled={locked}
					aria-label={m.selectItem(nameOf(item, m))}
					onClick={(event) => event.stopPropagation()}
					onCheckedChange={onToggle}
				/>
			</span>
		</span>
	);
}

/** 카드의 글: 사이트 · 이름 · 발췌 · 태그. 글이 없는 그림은 대체 이름을 화면 읽기에만 남긴다. */
function CardText({ hasVisual, ...card }: CardProps & { hasVisual: boolean }) {
	const { m } = useInboxUi();
	const { item, picks } = card;
	const { link, excerpt, tags, title, preview_media_id } = item;
	const name = nameOf(item, m);
	const heading = title || link?.title;
	const more = heading ? excerpt || link?.description : undefined;
	const fallback = isFallbackName(item);
	const picked = picks.ids.includes(item.id);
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
	const body = (
		<span className="flex min-w-0 flex-1 flex-col gap-1.5">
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
			{tags.length > 0 ? (
				<span className="truncate text-ink-soft text-type-caption">{tags.map((tag) => `#${tag}`).join(" ")}</span>
			) : null}
		</span>
	);
	if (hasVisual) {
		return <span className="flex w-full min-w-0 flex-col p-4 text-left">{body}</span>;
	}
	return (
		<span className="flex w-full min-w-0 items-start gap-2.5 p-3.5 text-left">
			<LeadingSlot
				item={item}
				picked={picked}
				picking={picks.picking}
				locked={picks.locked}
				onToggle={() => picks.toggle(item)}
			/>
			{body}
		</span>
	);
}

/** 모은 것이 그대로 보이는 카드: 이미지 카드는 좌상단 오버레이 체크박스, 글 카드는 좌상단 고정 슬롯 체크박스를 쓴다. */
export function ScrapCard(card: CardProps) {
	const { item, picks } = card;
	const { m } = useInboxUi();
	const picked = picks.ids.includes(item.id);
	const image = safeUrl(item.link?.image);
	const source = safeUrl(item.link?.url);
	const hasVisual = Boolean(item.preview_media_id || image);
	const name = nameOf(item, m);
	return (
		<article className="group/card">
			<BlockBox surface="fill" pointable selected={picked} corner="block">
				<span className="flex w-full min-w-0 flex-col">
					{item.preview_media_id ? (
						<MediaImage id={item.preview_media_id} />
					) : image ? (
						<img src={image} alt="" loading="lazy" draggable={false} className="block h-auto w-full" />
					) : null}
					<CardText {...card} hasVisual={hasVisual} />
				</span>
				{hasVisual ? (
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
				) : null}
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
		</article>
	);
}
