import { Button, ExcerptRow, Icon, Thumbnail, Tooltip } from "@monti-cms/ui";
import { ArrowDownToLine, Check, type LucideIcon, RotateCcw } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { memoOf } from "../model/link.ts";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath, nameOf, siteOf } from "./item-text.ts";
import { MediaImage } from "./media-image.tsx";
import { ReferenceMenu } from "./reference-menu.tsx";
import type { Linking } from "./use-linking.ts";

/** 조각 한 줄: 제목 · 메모 두 줄 · 도메인이나 작은 그림. 누르면 `onOpen`, 생략하면 인박스의 그 조각으로 간다. */
export function ReferenceRow({
	item,
	done,
	onOpen,
	actions,
	trailing,
}: {
	item: InboxListItem;
	done?: boolean;
	onOpen?: (item: InboxListItem) => void;
	actions?: ReactNode;
	trailing?: ReactNode;
}) {
	const { api, m } = useInboxUi();
	const { link, preview_media_id } = item;
	const heading = item.title || link?.title;
	const name = nameOf(item, m);
	const excerpt = heading ? memoOf(item) || link?.description : undefined;
	const to = itemPath(item.id);
	const open = (event: MouseEvent) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
		event.preventDefault();
		if (onOpen) onOpen(item);
		else api.navigate(to);
	};
	return (
		<ExcerptRow
			title={name}
			untitled={!heading}
			excerpt={excerpt === name ? undefined : excerpt}
			source={link ? siteOf(link) : undefined}
			media={
				preview_media_id ? (
					<Thumbnail size="preview">
						<MediaImage id={preview_media_id} cover />
					</Thumbnail>
				) : undefined
			}
			done={done}
			href={api.href(to)}
			onClick={open}
			actions={actions}
			trailing={trailing}
		/>
	);
}

/** 줄 위에 뜨는 아이콘 단추 하나. 말풍선은 하는 일만, 읽어 주는 이름은 어느 조각인지까지 말한다. */
function RowAction({
	icon,
	label,
	name,
	loading,
	disabled,
	onClick,
}: {
	icon: LucideIcon;
	label: string;
	name: string;
	loading: boolean;
	disabled: boolean;
	onClick: () => void;
}) {
	return (
		<Tooltip label={label}>
			<Button
				variant="quiet"
				size="xs"
				iconOnly
				aria-label={name}
				loading={loading}
				disabled={disabled}
				onClick={onClick}
			>
				{loading ? null : <Icon icon={icon} size="sm" />}
			</Button>
		</Tooltip>
	);
}

/** 지금 글에 연결된 조각 한 줄. 남은 조각은 `본문에 넣기` · `사용함으로 표시`, 쓴 조각은 `되돌리기`가 `⋯` 앞에 뜬다. */
export function LinkedRow({
	item,
	linking: { pending, isUsed, insert, setUsed, setLinked },
	onOpen,
}: {
	item: InboxListItem;
	linking: Linking;
	onOpen: (item: InboxListItem) => void;
}) {
	const { m } = useInboxUi();
	const used = isUsed(item);
	const name = nameOf(item, m);
	const busy = pending !== undefined;
	const doing = pending?.id === item.id ? pending.kind : undefined;
	return (
		<ReferenceRow
			item={item}
			done={used}
			onOpen={onOpen}
			actions={
				<>
					{used ? null : (
						<RowAction
							icon={ArrowDownToLine}
							label={m.insertToBody}
							name={m.insertItem(name)}
							loading={doing === "insert"}
							disabled={busy}
							onClick={() => void insert(item)}
						/>
					)}
					<RowAction
						icon={used ? RotateCcw : Check}
						label={used ? m.undoUsed : m.markUsed}
						name={used ? m.undoItemUsed(name) : m.markItemUsed(name)}
						loading={doing === "use"}
						disabled={busy}
						onClick={() => void setUsed(item, !used)}
					/>
					<ReferenceMenu
						item={item}
						size="xs"
						disabled={busy}
						copyable
						onInsert={used ? () => void insert(item) : undefined}
						onUnlink={() => void setLinked(item, false)}
					/>
				</>
			}
		/>
	);
}
