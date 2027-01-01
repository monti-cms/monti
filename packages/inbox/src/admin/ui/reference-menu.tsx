import { Button, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { ArrowDownToLine, ArrowUpRight, Check, Copy, ExternalLink, MoreHorizontal, Unlink } from "lucide-react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath, nameOf, safeUrl } from "./item-text.ts";
import { useCopyItem } from "./use-copy-item.ts";

/** 복사 줄. 담았음을 같은 자리에서 알리도록 눌러도 메뉴를 닫지 않는다. */
function CopyItem({ item }: { item: InboxListItem }) {
	const { m } = useInboxUi();
	const { copied, copy } = useCopyItem(item);
	return (
		<MenuItem closeOnClick={false} onClick={copy}>
			<Icon icon={copied ? Check : Copy} size="sm" />
			{copied ? m.copied : m.copy}
		</MenuItem>
	);
}

/** 연결한 자료 하나의 `⋯` 메뉴. 줄이나 바닥에 이미 선 단추의 일은 `onInsert` · `copyable`을 생략해 뺀다. */
export function ReferenceMenu({
	item,
	size,
	disabled,
	copyable = false,
	onInsert,
	onUnlink,
}: {
	item: InboxListItem;
	size: "xs" | "sm";
	disabled: boolean;
	copyable?: boolean;
	onInsert?: () => void;
	onUnlink: () => void;
}) {
	const { api, m } = useInboxUi();
	const source = safeUrl(item.link?.url);
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size={size} iconOnly aria-label={m.more(nameOf(item, m))} disabled={disabled}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			{onInsert ? (
				<MenuItem onClick={onInsert}>
					<Icon icon={ArrowDownToLine} size="sm" />
					{m.insertToBody}
				</MenuItem>
			) : null}
			{copyable ? <CopyItem item={item} /> : null}
			{source ? (
				<MenuItem onClick={() => window.open(source, "_blank", "noopener,noreferrer")}>
					<Icon icon={ArrowUpRight} size="sm" />
					{m.openOriginal}
				</MenuItem>
			) : null}
			<MenuItem onClick={() => api.navigate(itemPath(item.id))}>
				<Icon icon={ExternalLink} size="sm" />
				{m.openInInbox}
			</MenuItem>
			<MenuSeparator />
			<MenuItem onClick={onUnlink}>
				<Icon icon={Unlink} size="sm" />
				{m.unlink}
			</MenuItem>
		</Menu>
	);
}
