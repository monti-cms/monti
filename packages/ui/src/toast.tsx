import type { ReactNode } from "react";

export interface ToastProps {
	children: ReactNode;
}

/** 잠깐 떴다 사라지는 완료 알림(`저장했어요`). 띄우고 닫는 일은 쓰는 쪽이 맡는다. 떠 있는 면이라 깊이 단계 2다. */
export function Toast({ children }: ToastProps) {
	return (
		<div
			data-slot="toast"
			role="status"
			aria-live="polite"
			data-monti-level="2"
			className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface-2 px-3.5 font-sans text-ink text-type-menu shadow-2"
		>
			{children}
		</div>
	);
}
