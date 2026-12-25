import { BulkActionBar, Button, ContextMenuItem, ContextMenuSeparator, Divider, Icon } from "@monti-cms/ui";
import { FolderInput, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface MixedBulkBarProps {
	count: number;
	pending: boolean;
	onClear: () => void;
	onBulkMove: () => void;
	onBulkTrash: () => void;
	/** `폴더로 옮기기`와 `휴지통으로` 사이에 서는 화면 고유의 단추(글의 발행 · 발행 취소). */
	children?: ReactNode;
}

/** 고른 폴더와 항목에 함께 하는 하단 일괄 작업 막대(글 목록 · 미디어 공용). */
export function MixedBulkBar({ count, pending, onClear, onBulkMove, onBulkTrash, children }: MixedBulkBarProps) {
	const { bulk } = useMessages().list;
	return (
		<BulkActionBar
			count={count}
			label={bulk.toolbarLabel}
			selectedLabel={bulk.selectedCount(count)}
			clearLabel={bulk.clear}
			onClear={onClear}
		>
			<Button variant="quiet" size="md" disabled={pending} onClick={onBulkMove}>
				{bulk.move}
			</Button>
			{children}
			<Divider orientation="vertical" />
			<Button variant="danger" size="md" disabled={pending} onClick={onBulkTrash}>
				<Icon icon={Trash2} size="sm" />
				{bulk.toTrash}
			</Button>
		</BulkActionBar>
	);
}

export interface MixedBulkContextMenuProps {
	count: number;
	pending?: boolean;
	onBulkMove: () => void;
	onBulkTrash: () => void;
	/** `폴더로 옮기기`와 `휴지통으로` 사이에 서는 화면 고유의 메뉴(글의 발행 · 발행 취소). */
	children?: ReactNode;
}

/** 둘 이상 고른 상태에서 선택된 행·타일을 우클릭할 때 여는 공용 일괄 컨텍스트 메뉴(글 목록 · 미디어 공용). */
export function MixedBulkContextMenu({
	count,
	pending = false,
	onBulkMove,
	onBulkTrash,
	children,
}: MixedBulkContextMenuProps) {
	const { bulk } = useMessages().list;
	return (
		<>
			<ContextMenuItem disabled={pending} onClick={onBulkMove}>
				<Icon icon={FolderInput} size="sm" />
				<span>{bulk.moveCount(count)}</span>
			</ContextMenuItem>
			{children}
			<ContextMenuSeparator />
			<ContextMenuItem danger disabled={pending} onClick={onBulkTrash}>
				<Icon icon={Trash2} size="sm" />
				<span>{bulk.toTrashCount(count)}</span>
			</ContextMenuItem>
		</>
	);
}
