import { Card } from "@monti-cms/shared-ui";
import type { ReactNode } from "react";

// shadcn/ui(base-nova) empty(EmptyHeader · EmptyTitle · EmptyDescription · EmptyContent)를 Monti 카드(단계 1)에 담았다.

export interface EmptyStateProps {
	title: ReactNode;
	description?: ReactNode;
	/** 처음 할 일을 하나만 권하는 버튼. */
	action?: ReactNode;
}

/** 목록이 비었을 때 무엇이 여기에 모이는지와 처음 할 일을 알린다. */
export function EmptyState({ title, description, action }: EmptyStateProps) {
	return (
		<div className="w-70 max-w-full">
			<Card level={1}>
				<div data-slot="empty" className="flex flex-col items-start gap-2">
					<div data-slot="empty-header" className="flex flex-col gap-2">
						<div data-slot="empty-title" className="font-semibold text-type-body">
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
			</Card>
		</div>
	);
}
