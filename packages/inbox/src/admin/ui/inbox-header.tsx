import { HeaderCrumbButton, Icon, Menu, MenuItem, PageHeader, SegmentedControl } from "@monti-cms/ui";
import { Check, ChevronDown, LayoutGrid, List } from "lucide-react";
import type { InboxStatus } from "../../types.ts";
import type { InboxViewMode } from "../model/view-mode.ts";
import { DraftTrayButton } from "./draft-tray.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import { HeaderSearch } from "./inbox-items.tsx";
import { TagFilterButton, type TagFilterMenuProps } from "./tag-filter-menu.tsx";

const STATUSES: readonly InboxStatus[] = ["inbox", "archived"];

/** `인박스 ▾` · `보관됨 ▾` 제목. 글 · 미디어의 폴더 제목과 같은 모양이고, 누르면 두 자리 가운데 고른다. */
function StatusTitle({ status, onSelect }: { status: InboxStatus; onSelect: (status: InboxStatus) => void }) {
	const { m } = useInboxUi();
	const labels = { inbox: m.title, archived: m.archived };
	return (
		<Menu
			align="start"
			trigger={
				<HeaderCrumbButton variant="title">
					<span className="truncate">{labels[status]}</span>
					<span aria-hidden="true" className="shrink-0 text-ink-soft">
						<Icon icon={ChevronDown} size="sm" />
					</span>
				</HeaderCrumbButton>
			}
		>
			{STATUSES.map((each) => (
				<MenuItem key={each} onClick={() => onSelect(each)}>
					<span className="flex-1">{labels[each]}</span>
					<span className="inline-flex w-4 shrink-0 justify-end">
						{each === status ? <Icon icon={Check} size="sm" /> : null}
					</span>
				</MenuItem>
			))}
		</Menu>
	);
}

export interface InboxHeaderProps extends TagFilterMenuProps {
	/** 지금 조건에 맞는 조각 수. 읽는 중이면 없다. */
	total: number | undefined;
	search: string;
	view: InboxViewMode;
	trayOpen: boolean;
	onSelectStatus: (status: InboxStatus) => void;
	onSearch: (next: string) => void;
	onSelectView: (view: InboxViewMode) => void;
	onToggleTray: () => void;
}

/** 인박스 상단 머리: 제목 메뉴와 조각 수, 오른쪽에 검색 · (메이슨리: 태그 필터) · 보기 전환 · `초안 바구니`. */
export function InboxHeader({
	total,
	search,
	view,
	trayOpen,
	onSelectStatus,
	onSearch,
	onSelectView,
	onToggleTray,
	...tagFilter
}: InboxHeaderProps) {
	const { m } = useInboxUi();
	return (
		<PageHeader
			title={<StatusTitle status={tagFilter.status} onSelect={onSelectStatus} />}
			meta={total === undefined ? undefined : m.count(total)}
			actions={
				<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
					<HeaderSearch value={search} narrow={trayOpen} onChange={onSearch} />
					{view === "masonry" ? <TagFilterButton {...tagFilter} /> : null}
					<SegmentedControl
						iconOnly
						aria-label={m.view}
						value={view}
						onValueChange={(next) => onSelectView(next === "list" ? "list" : "masonry")}
						options={[
							{ value: "list", label: <Icon icon={List} size="sm" />, ariaLabel: m.list },
							{ value: "masonry", label: <Icon icon={LayoutGrid} size="sm" />, ariaLabel: m.masonry },
						]}
					/>
					<DraftTrayButton open={trayOpen} onToggle={onToggleTray} />
				</div>
			}
		/>
	);
}
