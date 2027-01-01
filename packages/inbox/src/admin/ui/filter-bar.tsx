import { Icon, SegmentedControl, ToggleButton } from "@monti-cms/ui";
import { LayoutGrid, List } from "lucide-react";
import { useState } from "react";
import type { InboxStatus } from "../../types.ts";
import type { InboxViewMode } from "../model/view-mode.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { useInboxTags } from "./queries.ts";

/** 펼치기 전에 보이는 태그 수. */
const SHOWN_TAGS = 8;

interface TagFilterProps {
	status: InboxStatus;
	tag: string | undefined;
	onTagChange: (tag: string | undefined) => void;
}

/** 많이 쓴 태그부터. 다시 누르면 풀린다. */
function TagFilter({ status, tag, onTagChange }: TagFilterProps) {
	const { api, m } = useInboxUi();
	const tags = useInboxTags(api, status);
	const [open, setOpen] = useState(false);
	const shown = open ? tags : tags.filter((item, index) => index < SHOWN_TAGS || item.tag === tag);
	if (tags.length === 0) return null;
	return (
		<fieldset aria-label={m.tags} className="m-0 flex min-w-0 flex-wrap items-center gap-1 p-0">
			{shown.map((item) => (
				<ToggleButton
					key={item.tag}
					size="sm"
					pressed={item.tag === tag}
					onClick={() => onTagChange(item.tag === tag ? undefined : item.tag)}
				>
					<span className="block max-w-40 truncate">{item.tag}</span>
				</ToggleButton>
			))}
			{shown.length < tags.length ? (
				<ToggleButton size="sm" pressed={false} onClick={() => setOpen(true)}>
					{m.moreTags(tags.length - shown.length)}
				</ToggleButton>
			) : open && tags.length > SHOWN_TAGS ? (
				<ToggleButton size="sm" pressed={false} onClick={() => setOpen(false)}>
					{m.collapseTags}
				</ToggleButton>
			) : null}
		</fieldset>
	);
}

export interface FilterBarProps extends TagFilterProps {
	onStatusChange: (status: InboxStatus) => void;
	view: InboxViewMode;
	onViewChange: (view: InboxViewMode) => void;
}

/** 목록을 좁히고 보기 방식을 바꾸는 줄. */
export function FilterBar({ status, onStatusChange, view, onViewChange, ...tags }: FilterBarProps) {
	const { m } = useInboxUi();
	return (
		<div className="flex items-start gap-3">
			<SegmentedControl
				aria-label={m.status}
				value={status}
				onValueChange={(next) => onStatusChange(next === "archived" ? "archived" : "inbox")}
				options={[
					{ value: "inbox", label: m.title },
					{ value: "archived", label: m.archived },
				]}
			/>
			<div className="flex min-h-8 min-w-0 flex-1 items-center">
				<TagFilter status={status} {...tags} />
			</div>
			<SegmentedControl
				iconOnly
				aria-label={m.view}
				value={view}
				onValueChange={(next) => onViewChange(next === "list" ? "list" : "masonry")}
				options={[
					{ value: "list", label: <Icon icon={List} size="sm" />, ariaLabel: m.list },
					{ value: "masonry", label: <Icon icon={LayoutGrid} size="sm" />, ariaLabel: m.masonry },
				]}
			/>
		</div>
	);
}
