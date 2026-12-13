import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils.ts";

// shadcn/ui(base-nova) card의 바깥 면. Monti 카드는 머리·본문 칸 없이 깊이 단계(0·1·2)만 고르는 면이다.

export type DepthLevel = 0 | 1 | 2;

const cardVariants = cva("border border-border p-4 text-ink", {
	variants: {
		level: {
			0: "rounded-2xl bg-surface-0",
			1: "rounded-4xl bg-surface-1 shadow-card",
			2: "rounded-2xl bg-surface-2 shadow-2",
		},
	},
});

export interface CardProps extends Omit<ComponentProps<"div">, "className" | "style"> {
	/** 깊이 단계. 0은 바탕, 1은 카드, 2는 떠 있는 면. 어두운 테마에서는 안쪽 칸의 바탕도 이 단계를 따른다. */
	level?: DepthLevel;
}

export function Card({ level = 1, ...props }: CardProps) {
	return (
		<div
			data-slot="card"
			data-level={level}
			data-monti-level={level}
			className={cn(cardVariants({ level }))}
			{...props}
		/>
	);
}
