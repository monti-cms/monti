import { Card } from "@monti-cms/shared-ui";
import type { ReactNode } from "react";

export interface EmptyStateProps {
	title: ReactNode;
	description?: ReactNode;
	/** 처음 할 일을 하나만 권하는 버튼. */
	action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
	return (
		<div className="monti-empty-box">
			<Card level={1}>
				<div className="monti-empty">
					<strong>{title}</strong>
					{description ? <p className="monti-empty-description">{description}</p> : null}
					{action}
				</div>
			</Card>
		</div>
	);
}
