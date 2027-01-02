import {
	Checkbox,
	Chip,
	ContextMenu,
	Icon,
	ItemLink,
	Table,
	TableBody,
	TableCell,
	TableGroupRow,
	TableHead,
	TableHeader,
	TableRow,
	Thumbnail,
} from "@monti-cms/ui";
import { Link2, StickyNote } from "lucide-react";
import { pinGroups } from "../model/list.ts";
import type { InboxListItem } from "./client.ts";
import { TrayMark } from "./draft-tray.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import { ItemMenuItems } from "./item-menu.tsx";
import { isFallbackName, itemPath, nameOf } from "./item-text.ts";
import { SourceButton } from "./item-tools.tsx";
import { activateItem, type ItemsViewProps } from "./item-view.ts";
import { MediaImage } from "./media-image.tsx";
import { TagColumnFilter } from "./tag-filter-menu.tsx";

/** 표 태그 칸에 한 줄로 보일 최대 칩 수. 넘으면 `+N` 칩으로 줄인다. */
const MAX_CELL_CHIPS = 2;

/** 표의 열 수: 체크박스 · 제목 · 태그 · 모은 날. */
const COLUMNS = 4;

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

function Row({
	item,
	picks,
	onOpen,
	menuActions,
	menuDisabled,
}: Omit<ItemsViewProps, "items"> & { item: InboxListItem }) {
	const { api, m } = useInboxUi();
	const picked = picks.ids.includes(item.id);
	const createdAt = new Date(item.created_at);
	const created = shortDate(createdAt, api.language);
	const fullCreated = new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(createdAt);
	const fallback = isFallbackName(item);
	const kindIcon = item.link ? Link2 : StickyNote;
	const name = nameOf(item, m);
	const row = (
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
						<span className="interaction-reveal interaction-opacity-motion inline-flex shrink-0 items-center focus-within:opacity-100 group-hover/row:opacity-100">
							<SourceButton item={item} />
						</span>
					)}
					<TrayMark id={item.id} />
				</span>
			</TableCell>
			<TableCell>
				{item.tags.length > 0 ? (
					<span className="flex w-full min-w-0 items-center gap-1">
						{item.tags.slice(0, MAX_CELL_CHIPS).map((tag) => (
							<span key={tag} className="flex min-w-0 shrink overflow-hidden">
								<Chip>
									<span className="block truncate">{tag}</span>
								</Chip>
							</span>
						))}
						{item.tags.length > MAX_CELL_CHIPS ? (
							<span className="flex shrink-0">
								<Chip>{m.moreTags(item.tags.length - MAX_CELL_CHIPS)}</Chip>
							</span>
						) : null}
					</span>
				) : null}
			</TableCell>
			<TableCell align="end">
				<span title={fullCreated} className="text-ink-soft tabular-nums">
					{created}
				</span>
			</TableCell>
		</TableRow>
	);
	if (!menuActions) return row;
	return (
		<ContextMenu disabled={menuDisabled} trigger={row}>
			<ItemMenuItems item={item} kind="context" actions={menuActions} />
		</ContextMenu>
	);
}

/** 조각을 한 줄씩 보는 보기. 글 · 미디어 표와 같은 좌측 체크박스 열, 태그 다중 필터 머리, 칩 태그 칸을 쓴다. 고정한 것이 있으면 `고정됨`과 `기타`로 나눠 선다. */
export function ListView({
	items,
	status = "inbox",
	selectedTags = [],
	onToggleTag,
	onClearTags,
	emptyState,
	...view
}: ItemsViewProps) {
	const { m } = useInboxUi();
	const { pinned, rest } = pinGroups(items);
	const filterable = onToggleTag !== undefined && onClearTags !== undefined;
	return (
		<div data-view="list">
			<Table layout="fixed" bleed aria-label={m.title}>
				<TableHeader>
					<TableRow>
						<TableHead compact />
						<TableHead widthPercent={52}>{m.titleField}</TableHead>
						<TableHead widthPercent={28} interactive={filterable}>
							{filterable ? (
								<TagColumnFilter
									status={status}
									selectedTags={selectedTags}
									onToggleTag={onToggleTag}
									onClearTags={onClearTags}
								/>
							) : (
								m.tags
							)}
						</TableHead>
						<TableHead widthPercent={20} align="end">
							{m.created}
						</TableHead>
					</TableRow>
				</TableHeader>
				{pinned.length > 0 ? (
					<TableBody key="pinned">
						<TableGroupRow colSpan={COLUMNS}>{m.pinned}</TableGroupRow>
						{pinned.map((item) => (
							<Row key={item.id} item={item} {...view} />
						))}
					</TableBody>
				) : null}
				<TableBody key="rest">
					{pinned.length > 0 && rest.length > 0 ? <TableGroupRow colSpan={COLUMNS}>{m.others}</TableGroupRow> : null}
					{rest.map((item) => (
						<Row key={item.id} item={item} {...view} />
					))}
				</TableBody>
			</Table>
			{items.length === 0 ? emptyState : null}
		</div>
	);
}
