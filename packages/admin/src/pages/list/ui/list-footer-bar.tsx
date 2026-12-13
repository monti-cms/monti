import { BulkActionBar, Button, Icon } from "@monti-cms/ui";
import { Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { BulkMoveFolderMenu } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { PaginationFooter } from "../../../shared/ui/pagination-footer.tsx";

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

/** 목록 바닥글: 공용 `PaginationFooter` + 활성 필터 수 및 모두 지우기. */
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
	const endPrefix =
		activeFilterCount > 0 || hasSearch ? (
			<div className="flex items-center gap-2">
				{activeFilterCount > 0 ? <span>{m.list.filtersCount(activeFilterCount)}</span> : null}
				{activeFilterCount === 0 && hasSearch ? (
					<Button variant="quiet" size="xs" onClick={onClearAllFilters}>
						{m.list.filterClear}
					</Button>
				) : null}
			</div>
		) : undefined;

	return (
		<PaginationFooter
			rangeLabel={m.list.range(from, to, total)}
			pageSize={pageSize}
			pageSizes={PAGE_SIZES}
			pageSizeAriaLabel={m.list.pageSize}
			formatPerPage={m.list.perPage}
			page={page}
			totalPages={totalPages}
			previousLabel={m.list.previous}
			nextLabel={m.list.next}
			endPrefix={endPrefix}
			onPageChange={onPageChange}
			onPageSizeChange={onPageSizeChange}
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
