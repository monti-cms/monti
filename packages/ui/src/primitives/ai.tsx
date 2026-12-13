import type { ReactNode } from "react";

/** AI가 바꾼 값. 값 글자만 AI 색이고, 사람이 고치면 쓰는 쪽에서 이 감싸개를 뗀다. */
export function AiText({ children }: { children: ReactNode }) {
	return (
		<span data-slot="ai-text" data-ai className="text-ai-text">
			{children}
		</span>
	);
}
