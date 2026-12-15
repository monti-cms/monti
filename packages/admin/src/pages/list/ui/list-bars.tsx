import { BulkActionBar, Button, Icon, Pager } from "@monti-cms/ui";
import { Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { BulkMoveFolderMenu } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

const PAGE_SIZES = [25, 50, 100] as const;

export interface ListPagerProps {
	page: number;
	totalPages: number;
	pageSize: 25 | 50 | 100;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange: (nextSize: 25 | 50 | 100) => void;
}

/** 상태 줄 왼쪽의 목록 쪽 이동과 쪽당 글 수. */
export function ListPager({ page, totalPages, pageSize, onPageChange, onPageSizeChange }: ListPagerProps) {
	const m = useMessages();
	return (
		<Pager
			page={page}
			totalPages={totalPages}
			previousLabel={m.list.previous}
			nextLabel={m.list.next}
			onPageChange={onPageChange}
			pageSize={pageSize}
			pageSizes={PAGE_SIZES}
			pageSizeLabel={m.list.pageSize}
			formatPageSize={m.list.perPage}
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
			<span aria-hidden="true" className="mx-1 h-4.5 w-px bg-line" />
			<Button variant="danger" size="md" disabled={pending} onClick={() => onBulkTrash(allIds, hasPublished)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.bulk.toTrash}
			</Button>
		</BulkActionBar>
	);
}
