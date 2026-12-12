import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";

export interface BulkActionBarProps {
	/** 고른 항목 수. 0이면 막대를 숨긴다. */
	count: number;
	/** 고른 항목에 할 일 버튼들. 지우는 일은 맨 끝에 둔다. */
	children: ReactNode;
	onClear: () => void;
	clearLabel?: string;
}

/**
 * 목록에서 고른 항목들에 한꺼번에 할 일을 모은 떠 있는 막대(깊이 단계 2). 놓을 자리는 쓰는 쪽이 정한다.
 * 왼쪽에 고른 수와 선택 해제(×), 구분선 뒤 오른쪽에 할 일 버튼들이 선다.
 */
export function BulkActionBar({ count, children, onClear, clearLabel = "선택 해제" }: BulkActionBarProps) {
	if (count <= 0) return null;
	return (
		<div
			data-slot="bulk-action-bar"
			role="toolbar"
			aria-label="일괄 작업"
			data-monti-level="2"
			className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2 py-1.5 font-sans text-ink shadow-2"
		>
			<span className="ps-2.5 font-semibold text-type-control tabular-nums">{count}개 선택</span>
			<Button variant="quiet" size="sm" iconOnly aria-label={clearLabel} onClick={onClear}>
				<Icon icon={X} size="sm" />
			</Button>
			<span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
			{children}
		</div>
	);
}
