import {
	Checkbox,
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
import { isFallbackName, itemPath, nameOf } from "./item-text.ts";
import { SourceButton } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { MediaImage } from "./media-image.tsx";

/** 표의 모은 날: 올해는 `MM. DD`, 다른 해는 `YY. MM. DD`로 줄여 좁은 화면에서도 잘리지 않게 한다. */
function shortDate(date: Date, language: string): string {
	const sameYear = date.getFullYear() === new Date().getFullYear();
	return new Intl.DateTimeFormat(
		language,
		sameYear ? { month: "2-digit", day: "2-digit" } : { year: "2-digit", month: "2-digit", day: "2-digit" },
	)
		.format(date)
		.replace(/\.$/, "");
}

function Row({ item, picks, onOpen }: Omit<ItemsViewProps, "items"> & { item: InboxListItem }) {
	const { api, m } = useInboxUi();
	const picked = picks.ids.includes(item.id);
	const createdAt = new Date(item.created_at);
	const created = shortDate(createdAt, api.language);
	const fullCreated = new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(createdAt);
	const fallback = isFallbackName(item);
	const kindIcon = item.link ? Link2 : StickyNote;
	const name = nameOf(item, m);
	return (
		<TableRow interactive selected={picked} onClick={(event) => activateItem(event, item, { picks, onOpen })}>
			<TableCell compact>
				<Checkbox
					checked={picked}
					disabled={picks.locked}
					aria-label={m.selectItem(name)}
					onClick={(event) => event.stopPropagation()}
					onCheckedChange={() => picks.toggle(item)}
				/>
			</TableCell>
			<TableCell>
				<span className="flex min-w-0 items-center gap-2.5">
					<Thumbnail>
						{item.preview_media_id ? (
							<MediaImage id={item.preview_media_id} cover />
						) : (
							<Icon icon={kindIcon} size="sm" />
						)}
					</Thumbnail>
					<span className="min-w-0 flex-1 truncate">
						<ItemLink tone={fallback ? "soft" : "strong"} href={api.href(itemPath(item.id))} draggable={false}>
							{name}
						</ItemLink>
					</span>
					{picks.picking ? null : (
						<span className="inline-flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100">
							<SourceButton item={item} />
						</span>
					)}
				</span>
			</TableCell>
			<TableCell>
				<span className="text-ink-soft">{item.tags.map((tag) => `#${tag}`).join(" ")}</span>
			</TableCell>
			<TableCell align="end">
				<span title={fullCreated} className="text-ink-soft tabular-nums">
					{created}
				</span>
			</TableCell>
		</TableRow>
	);
}

/** 조각을 한 줄씩 보는 보기. 글 · 미디어 표와 같은 좌측 체크박스 열과 고정 비율 열을 쓴다. */
export function ListView({ items, ...view }: ItemsViewProps) {
	const { m } = useInboxUi();
	return (
		<div data-view="list">
			<Table layout="fixed" bleed aria-label={m.title}>
				<TableHeader>
					<TableRow>
						<TableHead compact />
						<TableHead widthPercent={54}>{m.titleField}</TableHead>
						<TableHead widthPercent={24}>{m.tags}</TableHead>
						<TableHead widthPercent={22} align="end">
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
