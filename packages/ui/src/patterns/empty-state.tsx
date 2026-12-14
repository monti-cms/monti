import type { ReactNode } from "react";

export interface EmptyStateProps {
	/** 제목 위에 놓이는 일러스트(예: 큰 Monti 마스코트). */
	illustration?: ReactNode;
	title: ReactNode;
	description?: ReactNode;
	/** 처음 할 일. 주 버튼 하나를 앞에 두고, 다른 시작 방법이 있으면 보조 버튼으로 옆에 둔다. */
	action?: ReactNode;
}

/**
 * 목록이 비었을 때 무엇이 여기에 모이는지와 처음 할 일을 캔버스 위에 담백하게 알린다.
 * Monti 그림은 상태에 맞는 자세로 둔다: 빈 목록 `empty`, 검색 결과 없음 `search`, 없는 글 `dizzy`, 불러오기 오류 `problem`, 준비 중 `puddle`.
 * 빈 미디어처럼 그저 비어 있는 곳은 그림 없이 글과 버튼만 둔다.
 */
export function EmptyState({ illustration, title, description, action }: EmptyStateProps) {
	return (
		<div data-slot="empty" className="flex max-w-sm flex-col items-center gap-3.5 text-center">
			{illustration ? (
				<div data-slot="empty-illustration" className="mb-2 flex items-center justify-center">
					{illustration}
				</div>
			) : null}
			<div data-slot="empty-header" className="flex flex-col items-center gap-1">
				<div data-slot="empty-title" className="text-ink text-type-heading-lg">
					{title}
				</div>
				{description ? (
					<p data-slot="empty-description" className="m-0 text-ink-soft text-type-menu">
						{description}
					</p>
				) : null}
			</div>
			{action ? (
				<div data-slot="empty-content" className="flex flex-wrap justify-center gap-2">
					{action}
				</div>
			) : null}
		</div>
	);
}
