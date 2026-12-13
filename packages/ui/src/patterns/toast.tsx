import type { ReactNode } from "react";

export interface ToastProps {
	children: ReactNode;
}

/** 잠깐 떴다 사라지는 완료 알림(`저장했어요`). 뒤집힌 판(r12 · shadow-float)으로 캔버스 위에 또렷하게 뜬다. */
export function Toast({ children }: ToastProps) {
	return (
		<output
			data-slot="toast"
			aria-live="polite"
			data-monti-inverse=""
			className="inline-flex min-h-10 items-center gap-3 rounded-xl px-4 font-medium font-sans text-type-menu shadow-float has-[button]:pe-2"
		>
			{children}
		</output>
	);
}
