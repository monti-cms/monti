import { BlockBarPlace, BlockBox, Checkbox, ContextMenu, FloatingBar, ItemLink } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { InboxLink } from "../../types.ts";
import { isLinkOnly, memoOf } from "../model/link.ts";
import type { InboxListItem } from "./client.ts";
import { TrayMark } from "./draft-tray.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import { ItemMenuItems } from "./item-menu.tsx";
import { itemPath, nameOf, safeUrl } from "./item-text.ts";
import { PinButton, SourceButton } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { LinkStrip, LinkSummary } from "./link-strip.tsx";
import { MediaImage } from "./media-image.tsx";
import { useDraftTray } from "./use-draft-tray.ts";

/** 카드를 가리키거나 초점이 들어왔을 때만 드러난다. */
const ON_HOVER =
	"interaction-reveal interaction-opacity-motion focus-within:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100";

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

/** 링크 하나뿐인 카드의 몸: 왼쪽에 작은 그림, 오른쪽에 제목과 도메인. 오른쪽 위는 `원문` · `고정` 단추가 설 자리로 비운다. */
function LinkOnlyBody(card: CardProps & { link: InboxLink }) {
	const { m } = useInboxUi();
	const { item, link } = card;
	return (
		<div className="interaction-overlay-clearance flex w-full min-w-0 flex-col gap-2 p-3 text-left">
			<LinkSummary link={link} size="lg">
				<span className={item.status === "inbox" ? "pe-14" : "pe-8"}>
					<CardLink {...card}>
						<span className="line-clamp-2 whitespace-normal break-words">{nameOf(item, m)}</span>
					</CardLink>
				</span>
			</LinkSummary>
			<CardFoot item={item} />
		</div>
	);
}

/** 카드의 몸: 제목 · 메모 · 붙은 링크 · 맨 아랫줄. 글이 없는 그림은 이름을 화면 읽기에만 남긴다. */
function CardBody(card: CardProps) {
	const { m } = useInboxUi();
	const { item, picks } = card;
	const { link, title, preview_media_id } = item;
	if (link && isLinkOnly(item)) return <LinkOnlyBody {...card} link={link} />;
	const memo = memoOf(item);
	const silent = preview_media_id !== null && !title && !memo;
	const wordless = !title && !memo;
	const name = (
		<CardLink {...card} tone={wordless ? "soft" : "strong"}>
			<span
				className={
					silent
						? "sr-only"
						: `whitespace-normal break-words ${title ? "line-clamp-3" : memo ? "line-clamp-8 font-normal" : ""}`
				}
			>
				{title || memo || nameOf(item, m)}
			</span>
		</CardLink>
	);
	return (
		<>
			{silent ? name : null}
			<div
				className={`flex w-full min-w-0 flex-col gap-1.5 p-3 text-left empty:hidden ${
					preview_media_id === null ? "interaction-overlay-clearance" : ""
				}`}
			>
				{silent ? null : name}
				{title && memo ? <span className="line-clamp-4 break-words text-ink-soft text-type-menu">{memo}</span> : null}
				{link ? (
					// 카드 어디를 눌러도 상세가 열리도록 띠는 누름을 받지 않고, `원문` 단추만 받는다.
					<div className="pointer-events-none py-0.5">
						<LinkStrip
							link={link}
							action={
								picks.picking ? null : (
									<span className={`pointer-events-auto relative z-10 ${ON_HOVER}`}>
										<SourceButton item={item} />
									</span>
								)
							}
						/>
					</div>
				) : null}
				<CardFoot item={item} />
			</div>
		</>
	);
}

/** 모은 것이 그대로 보이는 카드. 호버 · 선택 시 카드 안 좌상단(`start-2 top-2`)에 둥근 체크박스가 겹쳐 선다. */
export function ScrapCard(card: CardProps) {
	const { item, picks, menuActions, menuDisabled } = card;
	const { m } = useInboxUi();
	const picked = picks.ids.includes(item.id);
	const source = isLinkOnly(item) ? safeUrl(item.link?.url) : undefined;
	const tools = !picks.picking && (source !== undefined || (menuActions !== undefined && item.status === "inbox"));
	const name = nameOf(item, m);
	const box = (
		<BlockBox surface="fill" pointable selected={picked} corner="block">
			<div className="flex w-full min-w-0 flex-col">
				{item.preview_media_id ? <MediaImage id={item.preview_media_id} /> : null}
				<CardBody {...card} />
			</div>
			<span
				className={`absolute start-2 top-2 z-10 ${
					picked || picks.picking ? "interaction-opacity-motion opacity-100" : ON_HOVER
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
			{tools ? (
				<div className={ON_HOVER}>
					<BlockBarPlace placement="inset-top-right">
						<FloatingBar label={m.itemTools}>
							{source ? <SourceButton item={item} /> : null}
							{menuActions ? (
								<PinButton
									item={item}
									size="xs"
									disabled={menuDisabled}
									onToggle={() => menuActions.onTogglePin(item)}
								/>
							) : null}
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
