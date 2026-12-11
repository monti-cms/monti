import type { ReactNode } from "react";
export interface ErrorBoxProps {
	children: ReactNode;
}
/** 보여 줄 수 없는 까닭을 제자리에 위험색 상자로 적는다. */
export function ErrorBox({ children }: ErrorBoxProps) {
	return (
		<div className="mt-error-box" role="alert">
			{children}
		</div>
	);
}
