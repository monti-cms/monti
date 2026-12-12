import { X } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "../lib/utils.ts";
import { AiMark } from "./ai.tsx";
import { Icon } from "./icon.tsx";

// shadcn/ui(base-nova) badge 모양에서 시작한 칩: 24px 높이, 채운 면(chip), 끝에 지우기 버튼이 설 수 있다.

export interface ChipProps {
	children: ReactNode;
	/** AI가 채운 값이면 말랑별이 앞에 서고 글자가 AI 색이 된다. */
	ai?: boolean;
	/** 있으면 끝에 지우기 버튼이 선다. */
	onRemove?: () => void;
	removeLabel?: string;
}

export function Chip({ children, ai, onRemove, removeLabel = "지우기" }: ChipProps) {
	return (
		<span
			data-slot="chip"
			data-ai={ai || undefined}
			className="inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-sm bg-chip px-2 text-ink text-type-chip data-ai:text-ai-text"
		>
			{ai ? <AiMark /> : null}
			{children}
			{onRemove ? (
				<button
					type="button"
					data-slot="chip-remove"
					aria-label={removeLabel}
					onClick={onRemove}
					className={`relative -mr-0.5 inline-flex cursor-pointer items-center justify-center rounded-xs text-label after:absolute after:-inset-[5px] hover:bg-chip-hover hover:text-ink ${focusRing}`}
				>
					<Icon icon={X} size="sm" />
				</button>
			) : null}
		</span>
	);
}
