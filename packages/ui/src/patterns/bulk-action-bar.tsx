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
 * 목록에서 고른 항목들에 한꺼번에 할 일을 모은 뒤집힌 떠 있는 막대(shadow-float). 모서리는 안쪽 버튼 + 여백 1.5.
 * 밝게는 짙은 바탕에 흰 글자, 어둡게는 맑은 흰 바탕에 짙은 글자로 서고, 안쪽 버튼 색은 `data-monti-inverse`가 자동으로 맞춘다.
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
			data-monti-inverse=""
			className="inline-flex h-11 items-center gap-1 rounded-around-1.5 ps-4 pe-1.5 font-sans font-semibold text-type-control shadow-float"
		>
			<span className="inline-flex items-center gap-1 pe-1 tabular-nums">
				{selectedLabel ?? `${count}개 선택`}
				<Button variant="quiet" size="xs" iconOnly aria-label={clearLabel} onClick={onClear}>
					<Icon icon={X} size="sm" />
				</Button>
			</span>
			{children}
		</div>
	);
}
