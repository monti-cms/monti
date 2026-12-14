import type { ReactNode } from "react";

export interface EmptyStateProps {
	/** 제목 위에 놓이는 일러스트(예: 큰 Monti 마스코트). */
	illustration?: ReactNode;
	/** 일러스트 아래 바닥 그림자 표시 여부. 이미 바닥에 퍼진 녹은 Monti에는 끈다. */
	ground?: boolean;
	title: ReactNode;
	description?: ReactNode;
	/** 처음 할 일을 하나만 권하는 버튼. */
	action?: ReactNode;
}

/** 목록이 비었을 때 무엇이 여기에 모이는지와 처음 할 일을 캔버스 위에 담백하게 알린다. */
export function EmptyState({ illustration, ground = true, title, description, action }: EmptyStateProps) {
	return (
		<div data-slot="empty" className="flex max-w-sm flex-col items-center gap-3.5 text-center">
			{illustration ? (
				<div data-slot="empty-illustration" className="relative mb-2 flex items-center justify-center">
					{illustration}
					{ground ? (
						<span
							aria-hidden="true"
							className="pointer-events-none absolute inset-x-[12%] -bottom-2.5 h-3.5 rounded-full bg-[image:var(--monti-mascot-ground)]"
						/>
					) : null}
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
				<div data-slot="empty-content" className="flex">
					{action}
				</div>
			) : null}
		</div>
	);
}
