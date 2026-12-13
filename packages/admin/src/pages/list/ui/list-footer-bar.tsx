import { BulkActionBar, Button, Icon, Menu, MenuItem, PageFooter } from "@monti-cms/ui";
import { ChevronDown, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { BulkMoveFolderMenu } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

const PAGE_SIZES = [25, 50, 100] as const;

export interface ListFooterBarProps {
	from: number;
	to: number;
	total: number;
	page: number;
	totalPages: number;
	pageSize: 25 | 50 | 100;
	activeFilterCount: number;
	hasSearch: boolean;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange: (nextSize: 25 | 50 | 100) => void;
	onClearAllFilters: () => void;
}

/** 목록 바닥글: 범위 요약 · 페이지 크기 선택 · 활성 필터 수 및 모두 지우기 · 페이지 이동. */
export function ListFooterBar({
	from,
	to,
	total,
	page,
	totalPages,
	pageSize,
	activeFilterCount,
	hasSearch,
	onPageChange,
	onPageSizeChange,
	onClearAllFilters,
}: ListFooterBarProps) {
	const m = useMessages();
	return (
		<PageFooter
			start={
				<>
					<span>{m.list.range(from, to, total)}</span>
					<Menu
						trigger={
							<Button variant="secondary" size="xs" aria-label={m.list.pageSize}>
								<span>{m.list.perPage(pageSize)}</span>
								<Icon icon={ChevronDown} size="sm" />
							</Button>
						}
					>
						{PAGE_SIZES.map((size) => (
							<MenuItem key={size} onClick={() => onPageSizeChange(size)}>
								{m.list.perPage(size)}
							</MenuItem>
						))}
					</Menu>
				</>
			}
			end={
				<>
					{activeFilterCount > 0 || hasSearch ? (
						<div className="flex items-center gap-2">
							{activeFilterCount > 0 ? <span>{m.list.filtersCount(activeFilterCount)}</span> : null}
							{activeFilterCount === 0 && hasSearch ? (
								<Button variant="quiet" size="xs" onClick={onClearAllFilters}>
									{m.list.filterClear}
								</Button>
							) : null}
						</div>
					) : null}
					{totalPages > 1 ? (
						<div className="flex items-center gap-1 tabular-nums">
							<Button
								variant="quiet"
								size="xs"
								iconOnly
								disabled={page <= 1}
								aria-label={m.list.previous}
								onClick={() => onPageChange(page - 1)}
							>
								<Icon icon={ChevronLeft} size="sm" />
							</Button>
							<span className="min-w-14 text-center tabular-nums">
								{page} / {totalPages}
							</span>
							<Button
								variant="quiet"
								size="xs"
								iconOnly
								disabled={page >= totalPages}
								aria-label={m.list.next}
								onClick={() => onPageChange(page + 1)}
							>
								<Icon icon={ChevronRight} size="sm" />
							</Button>
						</div>
					) : null}
				</>
			}
		/>
	);
}

export interface ListBulkBarProps {
	count: number;
	pending: boolean;
	folders: readonly Folder[];
	allIds: string[];
	publishIds: string[];
	unpublishIds: string[];
	hasPublished: boolean;
	onClear: () => void;
	onBulkMove: (ids: string[], folderId: string | null) => void;
	onBulkPublish: (ids: string[]) => void;
	onBulkUnpublish: (ids: string[]) => void;
	onBulkTrash: (ids: string[], hasPublished: boolean) => void;
}

/** 하단 중앙 플로팅 일괄 작업 막대. */
export function ListBulkBar({
	count,
	pending,
	folders,
	allIds,
	publishIds,
	unpublishIds,
	hasPublished,
	onClear,
	onBulkMove,
	onBulkPublish,
	onBulkUnpublish,
	onBulkTrash,
}: ListBulkBarProps) {
	const m = useMessages();
	return (
		<BulkActionBar
			count={count}
			label={m.list.bulk.toolbarLabel}
			selectedLabel={m.list.bulk.selectedCount(count)}
			clearLabel={m.list.bulk.clear}
			onClear={onClear}
		>
			<BulkMoveFolderMenu folders={folders} pending={pending} onSelect={(folderId) => onBulkMove(allIds, folderId)} />
			<Button
				variant="quiet"
				size="md"
				disabled={pending || publishIds.length === 0}
				onClick={() => onBulkPublish(publishIds)}
			>
				{m.list.bulk.publish}
			</Button>
			<Button
				variant="quiet"
				size="md"
				disabled={pending || unpublishIds.length === 0}
				onClick={() => onBulkUnpublish(unpublishIds)}
			>
				{m.list.bulk.unpublish}
			</Button>
			<span aria-hidden="true" className="mx-1 h-4.5 w-px bg-border" />
			<Button variant="danger" size="md" disabled={pending} onClick={() => onBulkTrash(allIds, hasPublished)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.bulk.toTrash}
			</Button>
		</BulkActionBar>
	);
}
