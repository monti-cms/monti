import { Button, Checkbox, CountBadge, Divider, Icon, Popover, PopoverRow, SearchInput } from "@monti-cms/ui";
import { ChevronDown, Tag } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { useInboxTags } from "./queries.ts";

/** 태그가 이보다 많으면 팝오버 위에 검색칸을 둔다(`FieldFilterOptions`와 동일). */
const SEARCHABLE_TAG_COUNT = 8;
/** 서버 `inbox.list`가 받는 최대 필터 태그 수. */
const MAX_FILTER_TAGS = 100;

export interface TagFilterMenuProps {
	status: InboxStatus;
	selectedTags: readonly string[];
	onToggleTag: (tag: string) => void;
	onClearTags: () => void;
}

/** 다중 선택 태그 필터 팝오버(`Checkbox` + 9개 이상 검색칸 + 초기화). `ListPage`의 `FieldFilterOptions`와 같은 형태다. */
function TagFilterPopover({
	status,
	selectedTags,
	onToggleTag,
	onClearTags,
	align,
	trigger,
}: TagFilterMenuProps & { align: "start" | "end"; trigger: ReactElement }) {
	const { api, m } = useInboxUi();
	const { tags, isPending, isError, isPlaceholderData, refetch } = useInboxTags(api, status);
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const searchable = tags.length > SEARCHABLE_TAG_COUNT;
	const needle = query.trim().toLowerCase();
	const shown = !searchable || needle === "" ? tags : tags.filter((item) => item.tag.toLowerCase().includes(needle));

	const handleOpenChange = (next: boolean) => {
		setOpen(next);
		if (!next) setQuery("");
	};

	return (
		<Popover
			open={open}
			onOpenChange={handleOpenChange}
			align={align}
			label={m.tagFilter}
			initialFocus="popup"
			trigger={trigger}
		>
			{isPending ? (
				<p role="status" className="m-0 px-2 py-1.5 text-ink-soft text-type-menu">
					{m.loading}
				</p>
			) : isError && tags.length === 0 ? (
				<div role="alert" className="flex items-center justify-between gap-2 px-1 py-1 text-type-menu">
					<span className="text-ink-soft">{m.tagsError}</span>
					<Button variant="quiet" size="xs" onClick={() => void refetch()}>
						{m.retry}
					</Button>
				</div>
			) : tags.length === 0 ? (
				<p className="m-0 px-2 py-1.5 text-ink-soft text-type-menu">{m.noTags}</p>
			) : (
				<div
					aria-busy={isPlaceholderData || undefined}
					className={`flex min-h-0 flex-col gap-0.5 ${searchable ? "w-60" : ""}`}
				>
					{searchable ? (
						<div className="shrink-0 pb-1.5">
							<SearchInput
								size="sm"
								value={query}
								onValueChange={setQuery}
								placeholder={m.tagFilter}
								aria-label={m.tagFilter}
								clearLabel={m.clear}
							/>
						</div>
					) : null}
					<div className="flex max-h-60 min-h-0 flex-col gap-0.5 overflow-y-auto">
						{shown.map((item) => {
							const checked = selectedTags.includes(item.tag);
							const atLimit = !checked && selectedTags.length >= MAX_FILTER_TAGS;
							return (
								<PopoverRow key={item.tag}>
									<Checkbox
										fullWidth
										disabled={isPlaceholderData || atLimit}
										checked={checked}
										onCheckedChange={() => {
											if (!isPlaceholderData && !atLimit) onToggleTag(item.tag);
										}}
										label={
											<span className="flex min-w-0 flex-1 items-center justify-between gap-2">
												<span className="min-w-0 flex-1 truncate">{item.tag}</span>
												<span className="shrink-0 text-ink-soft text-type-caption tabular-nums">{item.count}</span>
											</span>
										}
									/>
								</PopoverRow>
							);
						})}
						{searchable && shown.length === 0 ? (
							<p className="m-0 px-2 py-2 text-ink-soft text-type-label">{m.noResult}</p>
						) : null}
					</div>
					{selectedTags.length > 0 ? (
						<div className="mt-1 flex shrink-0 flex-col gap-1.5">
							<Divider />
							<div className="flex justify-end">
								<Button
									variant="quiet"
									size="xs"
									onClick={() => {
										onClearTags();
										handleOpenChange(false);
									}}
								>
									{m.clearTags}
								</Button>
							</div>
						</div>
					) : null}
				</div>
			)}
		</Popover>
	);
}

/** 메이슨리 보기의 상단 태그 필터 단추(리스트 보기에서는 표 `태그` 헤더를 쓰므로 숨긴다). */
export function TagFilterButton(props: TagFilterMenuProps) {
	const { m } = useInboxUi();
	const count = props.selectedTags.length;
	return (
		<TagFilterPopover
			{...props}
			align="end"
			trigger={
				<Button variant={count > 0 ? "secondary" : "quiet"} size="md" iconOnly={count === 0} aria-label={m.tagFilter}>
					<Icon icon={Tag} size="sm" />
					{count > 0 ? <CountBadge>{count}</CountBadge> : null}
				</Button>
			}
		/>
	);
}

/** 리스트 표의 `태그` 머리 열 다중 필터. 글 목록 표의 `ColumnFilterPopover`와 같은 형태다. */
export function TagColumnFilter(props: TagFilterMenuProps) {
	const { m } = useInboxUi();
	const count = props.selectedTags.length;
	return (
		<TagFilterPopover
			{...props}
			align="start"
			trigger={
				<Button variant="quiet" size="xs">
					<span className={count > 0 ? "min-w-0 truncate text-ink" : "min-w-0 truncate"}>{m.tags}</span>
					{count > 0 ? <CountBadge>{count}</CountBadge> : null}
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		/>
	);
}
