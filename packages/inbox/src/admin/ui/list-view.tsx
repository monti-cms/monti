import {
	Icon,
	ItemLink,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Thumbnail,
} from "@monti-cms/ui";
import { Link2, Paperclip, StickyNote } from "lucide-react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { isFallbackName, isFileLike, itemPath, nameOf } from "./item-text.ts";
import { ItemTools, PickOrder } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { MediaImage } from "./media-image.tsx";

function Row({ item, picks, onOpen }: Omit<ItemsViewProps, "items"> & { item: InboxListItem }) {
	const { api, m } = useInboxUi();
	const order = picks.ids.indexOf(item.id) + 1;
	const created = new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(new Date(item.created_at));
	const fallback = isFallbackName(item);
	const kindIcon = item.link ? Link2 : isFileLike(item) ? Paperclip : StickyNote;
	return (
		<TableRow interactive selected={order > 0} onClick={(event) => activateItem(event, item, { picks, onOpen })}>
			<TableCell>
				<span className="flex min-w-0 items-center gap-2.5">
					<Thumbnail>
						{item.preview_media_id ? (
							<MediaImage id={item.preview_media_id} cover />
						) : (
							<Icon icon={kindIcon} size="sm" />
						)}
					</Thumbnail>
					<span className={`min-w-0 flex-1 truncate ${fallback ? "font-normal text-ink-soft" : ""}`}>
						<ItemLink href={api.href(itemPath(item.id))} draggable={false}>
							{nameOf(item, m)}
						</ItemLink>
					</span>
					{order > 0 ? (
						<span className="shrink-0">
							<PickOrder order={order} />
						</span>
					) : picks.picking ? null : (
						<span className="inline-flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100">
							<ItemTools item={item} onPick={() => picks.toggle(item)} />
						</span>
					)}
				</span>
			</TableCell>
			<TableCell>
				<span className="text-ink-soft">{item.tags.map((tag) => `#${tag}`).join(" ")}</span>
			</TableCell>
			<TableCell align="end">
				<span className="text-ink-soft tabular-nums">{created}</span>
			</TableCell>
		</TableRow>
	);
}

/** 조각을 한 줄씩 보는 보기. 고정 비율 열로 긴 태그나 좁은 화면에서도 제목과 날짜가 잘리지 않는다. */
export function ListView({ items, ...view }: ItemsViewProps) {
	const { m } = useInboxUi();
	return (
		<div data-view="list">
			<Table layout="fixed" bleed aria-label={m.title}>
				<TableHeader>
					<TableRow>
						<TableHead widthPercent={56}>{m.titleField}</TableHead>
						<TableHead widthPercent={26}>{m.tags}</TableHead>
						<TableHead widthPercent={18} align="end">
							{m.created}
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{items.map((item) => (
						<Row key={item.id} item={item} {...view} />
					))}
				</TableBody>
			</Table>
		</div>
	);
}
