import type { ReactNode } from "react";

export interface ToastProps {
	children: ReactNode;
}

/** 잠깐 떴다 사라지는 완료 알림(`저장했어요`). 떠 있는 판(popover · shadow-float)으로 캔버스 위에 뜬다. 모서리는 안쪽 버튼 + 여백 2. */
export function Toast({ children }: ToastProps) {
	return (
		<output
			data-slot="toast"
			aria-live="polite"
			data-monti-surface="popover"
			className="inline-flex min-h-10 items-center gap-3 rounded-around-2 bg-popover px-4 font-medium font-sans text-ink text-type-menu shadow-float has-[button]:pe-2"
		>
			{children}
		</output>
	);
}
