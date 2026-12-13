import { X } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "../lib/utils.ts";
import { Icon } from "./icon.tsx";

// shadcn/ui(base-nova) badge 모양에서 시작한 칩: 28px 높이, 채운 면(chip), 끝에 지우기 버튼이 설 수 있다.

export interface ChipProps {
	children: ReactNode;
	/** AI가 채운 값이면 글자가 AI 색이 된다. */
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
			className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-md bg-chip px-2.5 py-1 text-ink text-type-chip data-ai:text-ai-text"
		>
			<span className="min-w-0 break-words">{children}</span>
			{onRemove ? (
				<button
					type="button"
					data-slot="chip-remove"
					aria-label={removeLabel}
					onClick={onRemove}
					className={`relative inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-xs text-label after:absolute after:-inset-1.5 hover:bg-chip-hover hover:text-ink ${focusRing}`}
				>
					<Icon icon={X} size="sm" />
				</button>
			) : null}
		</span>
	);
}
