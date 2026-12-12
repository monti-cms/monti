import { Sparkle } from "lucide-react";
import type { ReactNode } from "react";

/** 말랑별. AI가 바꾼 값 곁에 붙어 색만으로 알리지 않게 한다. */
export function AiMark() {
	return (
		<Sparkle
			data-slot="ai-mark"
			className="size-3.5 shrink-0 fill-current text-ai-text"
			strokeWidth={1.75}
			aria-hidden="true"
		/>
	);
}

/** AI가 바꾼 값. 값 글자만 AI 색이고, 사람이 고치면 쓰는 쪽에서 이 감싸개를 뗀다. */
export function AiText({ children }: { children: ReactNode }) {
	return (
		<span data-slot="ai-text" data-ai className="text-ai-text">
			{children}
		</span>
	);
}
