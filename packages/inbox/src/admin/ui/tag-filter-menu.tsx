import { Button, CountBadge, Divider, Icon, Popover, PopoverItem } from "@monti-cms/ui";
import { Check, ChevronDown, Tag } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { useInboxTags } from "./queries.ts";

export interface TagFilterMenuProps {
	status: InboxStatus;
	tag: string | undefined;
	onTagChange: (tag: string | undefined) => void;
}

/** 태그 목록 팝오버 본문. 상단 필터 단추와 표 `태그` 머리 열이 함께 쓴다. */
function TagFilterPopover({
	status,
	tag,
	onTagChange,
	align,
	trigger,
}: TagFilterMenuProps & { align: "start" | "end"; trigger: ReactElement }) {
	const { api, m } = useInboxUi();
	const tags = useInboxTags(api, status);
	const [open, setOpen] = useState(false);

	const pick = (next: string | undefined) => {
		onTagChange(next);
		setOpen(false);
	};

	return (
		<Popover
			open={open}
			onOpenChange={setOpen}
			align={align}
			label={m.tagFilter}
			initialFocus="popup"
			trigger={trigger}
		>
			{tags.length === 0 ? (
				<p className="m-0 px-2 py-1.5 text-ink-soft text-type-menu">{m.noTags}</p>
			) : (
				<div className="flex flex-col gap-0.5">
					{tags.map((item) => {
						const active = item.tag === tag;
						return (
							<PopoverItem key={item.tag} selected={active} onClick={() => pick(active ? undefined : item.tag)}>
								<span className="min-w-0 flex-1 truncate">{item.tag}</span>
								<span className="shrink-0 text-ink-soft text-type-caption tabular-nums">{item.count}</span>
								<span className="inline-flex w-4 shrink-0 justify-end">
									{active ? <Icon icon={Check} size="sm" /> : null}
								</span>
							</PopoverItem>
						);
					})}
					{tag ? (
						<>
							<Divider />
							<PopoverItem onClick={() => pick(undefined)}>
								<span className="text-ink-soft">{m.clearFilters}</span>
							</PopoverItem>
						</>
					) : null}
				</div>
			)}
		</Popover>
	);
}

/** 상단 1줄 도구 막대의 태그 필터 단추. */
export function TagFilterButton(props: TagFilterMenuProps) {
	const { m } = useInboxUi();
	const active = props.tag !== undefined;
	return (
		<TagFilterPopover
			{...props}
			align="end"
			trigger={
				<Button
					variant={active ? "secondary" : "quiet"}
					size="md"
					iconOnly={!active}
					aria-label={m.tagFilter}
					title={m.tagFilter}
				>
					<Icon icon={Tag} size="sm" />
					{active ? <CountBadge>1</CountBadge> : null}
				</Button>
			}
		/>
	);
}

/** 리스트 표의 `태그` 머리 열 필터. 글 목록 표의 `ColumnFilterPopover`와 같은 형태다. */
export function TagColumnFilter(props: TagFilterMenuProps) {
	const { m } = useInboxUi();
	const active = props.tag !== undefined;
	return (
		<TagFilterPopover
			{...props}
			align="start"
			trigger={
				<Button variant="quiet" size="xs">
					<span className={active ? "min-w-0 truncate text-ink" : "min-w-0 truncate"}>{m.tags}</span>
					{active ? <CountBadge>1</CountBadge> : null}
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		/>
	);
}
