import { BulkActionBar, Button, Divider, Icon } from "@monti-cms/ui";
import { Trash2 } from "lucide-react";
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
