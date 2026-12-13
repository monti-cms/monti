import type { ReactNode } from "react";

export interface EmptyStateProps {
	title: ReactNode;
	description?: ReactNode;
	/** 처음 할 일을 하나만 권하는 버튼. */
	action?: ReactNode;
}

/** 목록이 비었을 때 무엇이 여기에 모이는지와 처음 할 일을 캔버스 위에 담백하게 알린다. */
export function EmptyState({ title, description, action }: EmptyStateProps) {
	return (
		<div data-slot="empty" className="flex max-w-sm flex-col items-center gap-3 text-center">
			<div data-slot="empty-header" className="flex flex-col items-center gap-1">
				<div data-slot="empty-title" className="font-semibold text-ink text-type-body">
					{title}
				</div>
				{description ? (
					<p data-slot="empty-description" className="m-0 text-label text-type-menu">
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
