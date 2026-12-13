import { BulkActionBar, Button, Icon, Menu, MenuItem, PageFooter } from "@monti-cms/ui";
import { ChevronDown, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { BulkMoveFolderMenu } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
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

/** 미디어 바닥글: 현재 범위 · 페이지 크기 선택 · 페이지 이동. */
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
		<PageFooter
			start={
				<>
					<span className="min-w-28 tabular-nums">{m.media.range(from, to, total)}</span>
					<Menu
						trigger={
							<Button variant="secondary" size="xs" aria-label={m.media.pageSize}>
								<span>{m.media.perPage(pageSize)}</span>
								<Icon icon={ChevronDown} size="sm" />
							</Button>
						}
					>
						{MEDIA_PAGE_SIZES.map((size) => (
							<MenuItem key={size} onClick={() => onPageSizeChange(size)}>
								{m.media.perPage(size)}
							</MenuItem>
						))}
					</Menu>
				</>
			}
			end={
				totalPages > 1 ? (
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
				) : undefined
			}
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
