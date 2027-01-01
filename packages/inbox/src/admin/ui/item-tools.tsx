import { Button, ButtonLink, CountBadge, Icon } from "@monti-cms/ui";
import { ArrowUpRight } from "lucide-react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf, safeUrl } from "./item-text.ts";

/** 조각을 가리키면 드러나는 단추: 원문 열기와 고르기. */
export function ItemTools({ item, onPick }: { item: InboxListItem; onPick: () => void }) {
	const { m } = useInboxUi();
	const source = safeUrl(item.link?.url);
	return (
		<>
			{source ? (
				<ButtonLink
					variant="quiet"
					size="xs"
					href={source}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={m.openSource}
					title={m.openSource}
					onClick={(event) => event.stopPropagation()}
				>
					<Icon icon={ArrowUpRight} size="sm" />
				</ButtonLink>
			) : null}
			<Button
				variant="quiet"
				size="xs"
				aria-label={m.selectItem(nameOf(item, m))}
				onClick={(event) => {
					event.stopPropagation();
					onPick();
				}}
			>
				{m.select}
			</Button>
		</>
	);
}

/** 고른 차례. */
export function PickOrder({ order }: { order: number }) {
	const { m } = useInboxUi();
	return (
		<span role="img" aria-label={m.picked(order)}>
			<CountBadge tone="primary">{order}</CountBadge>
		</span>
	);
}
