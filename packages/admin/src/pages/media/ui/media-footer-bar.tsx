import { BulkActionBar, Button, Icon } from "@monti-cms/ui";
import { Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { BulkMoveFolderMenu } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { PaginationFooter } from "../../../shared/ui/pagination-footer.tsx";
import { MEDIA_PAGE_SIZES, type MediaPageSize } from "../model/media-model.ts";

export interface MediaFooterBarProps {
	from: number;
	to: number;
	total: number;
	page: number;
	totalPages: number;
	pageSize: MediaPageSize;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange: (nextSize: MediaPageSize) => void;
}

/** 미디어 바닥글: 공용 `PaginationFooter`에 미디어 범위·페이지 크기를 연결한다. */
export function MediaFooterBar({
	from,
	to,
	total,
	page,
	totalPages,
	pageSize,
	onPageChange,
	onPageSizeChange,
}: MediaFooterBarProps) {
	const m = useMessages();
	return (
		<PaginationFooter
			rangeLabel={m.media.range(from, to, total)}
			pageSize={pageSize}
			pageSizes={MEDIA_PAGE_SIZES}
			pageSizeAriaLabel={m.media.pageSize}
			formatPerPage={m.media.perPage}
			page={page}
			totalPages={totalPages}
			previousLabel={m.list.previous}
			nextLabel={m.list.next}
			onPageChange={onPageChange}
			onPageSizeChange={onPageSizeChange}
		/>
	);
}

export interface MediaBulkBarProps {
	count: number;
	pending: boolean;
	folders: readonly Folder[];
	selectedIds: readonly string[];
	onClear: () => void;
	onBulkMove: (ids: readonly string[], folderId: string | null) => void;
	onBulkTrash: (ids: readonly string[]) => void;
}

/** 미디어 다중 선택 하단 일괄 작업 막대. */
export function MediaBulkBar({
	count,
	pending,
	folders,
	selectedIds,
	onClear,
	onBulkMove,
	onBulkTrash,
}: MediaBulkBarProps) {
	const m = useMessages();
	return (
		<BulkActionBar
			count={count}
			label={m.list.bulk.toolbarLabel}
			selectedLabel={m.media.bulkSelectedCount(count)}
			clearLabel={m.list.bulk.clear}
			onClear={onClear}
		>
			<BulkMoveFolderMenu
				folders={folders}
				pending={pending}
				onSelect={(folderId) => onBulkMove(selectedIds, folderId)}
			/>
			<span aria-hidden="true" className="mx-1 h-4.5 w-px bg-border" />
			<Button variant="danger" size="md" disabled={pending} onClick={() => onBulkTrash(selectedIds)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.bulk.toTrash}
			</Button>
		</BulkActionBar>
	);
}
