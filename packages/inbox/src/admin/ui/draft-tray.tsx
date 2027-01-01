import { Button, CountBadge, FloatingPanel, Icon, ItemLink, Thumbnail, ToggleButton, Tooltip } from "@monti-cms/ui";
import { FileCheck2, FileStack, Link2, StickyNote, X } from "lucide-react";
import { type MouseEvent, useState } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { isFallbackName, itemPath, nameOf } from "./item-text.ts";
import { MediaImage } from "./media-image.tsx";
import { PromoteDialog, PromoteWarnings, usePromote } from "./promote.tsx";
import { useDraftTray } from "./use-draft-tray.ts";

// 초안 바구니: 조각을 읽으며 담아 둔 글감. 담은 것들로 새 글 초안 하나를 만든다.

/** 상단 머리의 `초안 바구니` 아이콘 단추. 이름은 말풍선으로, 담은 것이 있으면 개수를 알약으로 보인다. */
export function DraftTrayButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
	const { m } = useInboxUi();
	const { items } = useDraftTray();
	const label = m.trayCount(items.length);
	return (
		<Tooltip label={label}>
			<ToggleButton pressed={open} iconOnly={items.length === 0} aria-label={label} onClick={onToggle}>
				<span className="flex items-center gap-1.5">
					<Icon icon={FileStack} />
					{items.length > 0 ? <CountBadge>{items.length}</CountBadge> : null}
				</span>
			</ToggleButton>
		</Tooltip>
	);
}

/** 바구니에 담긴 조각임을 카드 · 줄에서 조용히 알리는 표시. */
export function TrayMark({ id }: { id: string }) {
	const { m } = useInboxUi();
	if (!useDraftTray().has(id)) return null;
	return (
		<span className="inline-flex shrink-0 items-center gap-1 text-ink-soft text-type-caption">
			<Icon icon={FileCheck2} size="sm" />
			{m.kept}
		</span>
	);
}

function TrayRow({
	item,
	onOpen,
	onRemove,
}: {
	item: InboxListItem;
	onOpen: (id: string) => void;
	onRemove: (id: string) => void;
}) {
	const { api, m } = useInboxUi();
	const name = nameOf(item, m);
	const open = (event: MouseEvent) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onOpen(item.id);
	};
	return (
		<li className="flex min-w-0 items-center gap-2">
			<span className="flex min-w-0 flex-1 text-type-control">
				<ItemLink
					tone={isFallbackName(item) ? "soft" : "strong"}
					href={api.href(itemPath(item.id))}
					title={name}
					onClick={open}
					icon={
						<Thumbnail>
							{item.preview_media_id ? (
								<MediaImage id={item.preview_media_id} cover />
							) : (
								<Icon icon={item.link ? Link2 : StickyNote} size="sm" />
							)}
						</Thumbnail>
					}
				>
					{name}
				</ItemLink>
			</span>
			<Tooltip label={m.trayRemove}>
				<Button
					variant="quiet"
					size="xs"
					iconOnly
					aria-label={m.trayRemoveItem(name)}
					onClick={() => onRemove(item.id)}
				>
					<Icon icon={X} size="sm" />
				</Button>
			</Tooltip>
		</li>
	);
}

/** 오른쪽 `초안 바구니` 패널: 담은 조각들을 훑어 빼거나 비우고, 모두 이어 새 초안을 만든다. */
export function DraftTrayPanel({ onOpen, onClose }: { onOpen: (id: string) => void; onClose: () => void }) {
	const { m } = useInboxUi();
	const { items, remove, clear } = useDraftTray();
	const [making, setMaking] = useState(false);
	const promotion = usePromote(() => {
		setMaking(false);
		clear();
	});
	return (
		<>
			<FloatingPanel
				title={m.trayCount(items.length)}
				closeLabel={m.close}
				onClose={onClose}
				headerActions={
					items.length > 0 ? (
						<Button
							variant="quiet"
							size="sm"
							// 패널이 열리며 이 단추가 머리의 `초안 바구니` 단추 자리에 선다. 그 단추를 두 번 누른 둘째 누름으로는 비우지 않는다.
							onClick={(event) => event.detail < 2 && clear()}
						>
							{m.trayClear}
						</Button>
					) : undefined
				}
				footer={
					<div className="flex justify-end">
						<Button
							variant="primary"
							disabled={items.length === 0 || !promotion.ready}
							onClick={() => {
								promotion.reset();
								setMaking(true);
							}}
						>
							{m.promote}
						</Button>
					</div>
				}
			>
				{items.length === 0 ? (
					<p className="m-0 text-ink-soft text-type-menu">{m.trayEmpty}</p>
				) : (
					<ul className="m-0 flex list-none flex-col gap-2 p-0">
						{items.map((item) => (
							<TrayRow key={item.id} item={item} onOpen={onOpen} onRemove={remove} />
						))}
					</ul>
				)}
			</FloatingPanel>
			<PromoteDialog
				open={making && promotion.made === undefined}
				promotion={promotion}
				count={items.length}
				showIncludeBody={items.length === 1 && items[0]?.has_body === true}
				onClose={() => setMaking(false)}
				onPromote={(includeBody) =>
					void promotion.promote(
						items.map((item) => item.id),
						{ includeBody },
					)
				}
			/>
			<PromoteWarnings promotion={promotion} />
		</>
	);
}
