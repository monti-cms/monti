import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";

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
 * 목록에서 고른 항목들에 한꺼번에 할 일을 모은 뒤집힌 떠 있는 막대(shadow-float). 모서리는 안쪽 버튼 + 여백 2.
 * 반대 테마의 한 조각(`data-monti-inverse`)이라 바탕 · 글자 · 안쪽 버튼 색이 모두 반대 테마의 값으로 선다.
 */
export function BulkActionBar(inputProps: BulkActionBarProps) {
	const uiText = useUiMessages();
	const {
		count,
		children,
		onClear,
		clearLabel = uiText.clearSelection,
		label = uiText.bulkActions,
		selectedLabel,
	} = inputProps;

	if (count <= 0) return null;
	return (
		<div
			data-slot="bulk-action-bar"
			role="toolbar"
			aria-label={label}
			data-monti-inverse=""
			className="inline-flex h-11 items-center gap-1 rounded-around-2 ps-4 pe-2 font-sans font-semibold text-type-control shadow-float"
		>
			<span className="inline-flex items-center gap-2 pe-1 tabular-nums">
				{selectedLabel ?? uiText.selectedCount(count)}
				<Button variant="quiet" size="xs" iconOnly aria-label={clearLabel} onClick={onClear}>
					<Icon icon={X} size="sm" />
				</Button>
			</span>
			{children}
		</div>
	);
}
