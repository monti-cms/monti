import type { ReactNode } from "react";
export interface ErrorNoteProps {
	title: ReactNode;
	children?: ReactNode;
	actions?: ReactNode;
}
/** 실패한 일과 이유, 다음 동작을 제자리에 적는다. */
export function ErrorNote({ title, children, actions }: ErrorNoteProps) {
	return (
		<div className="mt-error-note" role="alert">
			<span className="mt-error-note-title">{title}</span>
			{children && <span className="mt-error-note-detail">{children}</span>}
			{actions && <span className="mt-error-note-actions">{actions}</span>}
		</div>
	);
}
