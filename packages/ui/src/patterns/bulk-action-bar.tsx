import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";

export interface BulkActionBarProps {
	/** 고른 항목 수. 0이면 막대를 숨긴다. */
	count: number;
	/** 고른 항목에 할 일 버튼들. 지우는 일은 맨 끝에 둔다. */
	children: ReactNode;
	onClear: () => void;
	/** 선택 해제 버튼 접근성 이름. */
	clearLabel?: string;
	/** 도구 막대 접근성 이름. */
	label?: string;
	/** 고른 개수 표시 문구(생략 시 `${count}개 선택`). */
	selectedLabel?: string;
}

/**
 * 목록에서 고른 항목들에 한꺼번에 할 일을 모은 떠 있는 막대(깊이 단계 2). 놓을 자리는 쓰는 쪽이 정한다.
 * 왼쪽에 고른 수와 선택 해제(×), 구분선 뒤 오른쪽에 할 일 버튼들이 선다.
 */
export function BulkActionBar({
	count,
	children,
	onClear,
	clearLabel = "선택 해제",
	label = "일괄 작업",
	selectedLabel,
}: BulkActionBarProps) {
	if (count <= 0) return null;
	return (
		<div
			data-slot="bulk-action-bar"
			role="toolbar"
			aria-label={label}
			data-monti-level="2"
			className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-surface-2 px-1.5 font-sans text-ink shadow-2"
		>
			<span className="inline-flex h-7 items-center gap-1 rounded-full bg-button ps-2.5 pe-0.5 font-medium text-type-label tabular-nums">
				{selectedLabel ?? `${count}개 선택`}
				<Button variant="quiet" size="xs" iconOnly aria-label={clearLabel} onClick={onClear}>
					<Icon icon={X} size="sm" />
				</Button>
			</span>
			{children}
		</div>
	);
}
