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
import { Link2, StickyNote } from "lucide-react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath, nameOf } from "./item-text.ts";
import { ItemTools, PickOrder } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { MediaImage } from "./media-image.tsx";

function Row({ item, picks, onOpen }: Omit<ItemsViewProps, "items"> & { item: InboxListItem }) {
	const { api, m } = useInboxUi();
	const order = picks.ids.indexOf(item.id) + 1;
	const created = new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(new Date(item.created_at));
	return (
		<TableRow interactive selected={order > 0} onClick={(event) => activateItem(event, item, { picks, onOpen })}>
			<TableCell grow>
				<span className="flex min-w-0 items-center gap-2.5">
					<Thumbnail>
						{item.preview_media_id ? (
							<MediaImage id={item.preview_media_id} cover />
						) : (
							<Icon icon={item.link ? Link2 : StickyNote} size="sm" />
						)}
					</Thumbnail>
					<ItemLink href={api.href(itemPath(item.id))} draggable={false}>
						{nameOf(item, m)}
					</ItemLink>
				</span>
			</TableCell>
			<TableCell align="end">
				{order > 0 ? (
					<PickOrder order={order} />
				) : picks.picking ? null : (
					<span className="inline-flex items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100">
						<ItemTools item={item} onPick={() => picks.toggle(item)} />
					</span>
				)}
			</TableCell>
			<TableCell>
				<span className="text-ink-soft">{item.tags.map((tag) => `#${tag}`).join(" ")}</span>
			</TableCell>
			<TableCell>
				<span className="text-ink-soft tabular-nums">{created}</span>
			</TableCell>
		</TableRow>
	);
}

/** 조각을 한 줄씩 보는 보기. */
export function ListView({ items, ...view }: ItemsViewProps) {
	const { m } = useInboxUi();
	return (
		<div data-view="list">
			<Table bleed aria-label={m.title}>
				<TableHeader>
					<TableRow>
						<TableHead grow>{m.titleField}</TableHead>
						<TableHead compact />
						<TableHead>{m.tags}</TableHead>
						<TableHead>{m.created}</TableHead>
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
