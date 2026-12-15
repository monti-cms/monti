import type { ReactNode } from "react";

export interface ToastProps {
	children: ReactNode;
}

/** 잠깐 떴다 사라지는 완료 알림(`저장했어요`). 떠 있는 판(popover · shadow-float)으로 캔버스 위에 뜬다. 모서리는 안쪽 버튼 + 여백 1.5. */
export function Toast({ children }: ToastProps) {
	return (
		<output
			data-slot="toast"
			aria-live="polite"
			data-monti-surface="popover"
			className="inline-flex min-h-10 items-center rounded-around-1.5 bg-popover px-label-4/2.5 font-medium font-sans text-ink text-type-menu shadow-float has-[button]:pe-1.5"
		>
			{children}
		</output>
	);
}
