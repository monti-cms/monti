import { ButtonLink, Icon, ToggleButton, Tooltip } from "@monti-cms/ui";
import { ArrowUpRight, Pin, PinOff } from "lucide-react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl } from "./item-text.ts";

/** 링크 조각을 가리킬 때만 드러나는 원문 열기 아이콘 단추. */
export function SourceButton({ item }: { item: InboxListItem }) {
	const { m } = useInboxUi();
	const source = safeUrl(item.link?.url);
	if (!source) return null;
	return (
		<Tooltip label={m.openSource}>
			<ButtonLink
				variant="quiet"
				size="xs"
				iconOnly
				href={source}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={m.openSource}
				onClick={(event) => event.stopPropagation()}
			>
				<Icon icon={ArrowUpRight} size="sm" />
			</ButtonLink>
		</Tooltip>
	);
}

/** 위로 고정하고 푸는 아이콘 단추. 이름은 그대로 두고 눌린 상태로 고정했음을 알린다. 보관한 조각은 고정할 수 없어 단추도 없다. */
export function PinButton({
	item,
	size = "sm",
	disabled,
	onToggle,
}: {
	item: Pick<InboxListItem, "status" | "pinned_at">;
	size?: "xs" | "sm";
	disabled?: boolean;
	onToggle: () => void;
}) {
	const { m } = useInboxUi();
	if (item.status !== "inbox") return null;
	const pinned = item.pinned_at !== null;
	return (
		<Tooltip label={pinned ? m.unpin : m.pin}>
			<ToggleButton iconOnly size={size} pressed={pinned} aria-label={m.pin} disabled={disabled} onClick={onToggle}>
				<Icon icon={pinned ? PinOff : Pin} size="sm" />
			</ToggleButton>
		</Tooltip>
	);
}
