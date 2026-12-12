import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "../lib/cx.ts";
import { AiMark } from "./ai.tsx";
import { Icon } from "./icon.tsx";

export type DepthLevel = 0 | 1 | 2;

export interface CardProps extends ComponentProps<"div"> {
	/** 깊이 단계. 0은 바탕, 1은 카드, 2는 떠 있는 면. 어두운 테마에서는 안쪽 칸의 바탕도 이 단계를 따른다. */
	level?: DepthLevel;
}

export function Card({ level = 1, className, ...rest }: CardProps) {
	return <div {...rest} className={cx("monti-card", className)} data-level={level} data-monti-level={level} />;
}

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
		<span className="monti-chip" data-ai={ai || undefined}>
			{ai ? <AiMark /> : null}
			{children}
			{onRemove ? (
				<button type="button" className="monti-chip-remove" aria-label={removeLabel} onClick={onRemove}>
					<Icon icon={X} size="sm" />
				</button>
			) : null}
		</span>
	);
}
