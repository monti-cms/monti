import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils.ts";

// shadcn/ui(base-nova) card의 바깥 면. Monti 카드는 머리·본문 칸 없이 어느 바탕(frame · block · popover)인지만 고르는 면이다.

export type CardSurface = "frame" | "block" | "popover";

const cardVariants = cva("rounded-block p-4 text-ink", {
	variants: {
		surface: {
			frame: "bg-frame",
			block: "bg-block",
			popover: "bg-popover shadow-float",
		},
	},
});

export interface CardProps extends Omit<ComponentProps<"div">, "className" | "style"> {
	/** 바탕. frame은 회색 틀, block은 흰 판, popover는 떠 있는 판. 안쪽 칸의 색도 이 바탕을 따른다. */
	surface?: CardSurface;
}

export function Card({ surface = "block", ...props }: CardProps) {
	return <div data-slot="card" data-monti-surface={surface} className={cn(cardVariants({ surface }))} {...props} />;
}
