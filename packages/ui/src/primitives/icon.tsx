import type { LucideIcon } from "lucide-react";
import { cn } from "../lib/utils.ts";

export type IconSize = "sm" | "md" | "lg";

const SIZES: Record<IconSize, string> = { sm: "size-3.5", md: "size-4", lg: "size-5" };

/** Lucide 아이콘을 한 굵기(1.75)·한 크기 규칙(14 · 16 · 20px)으로 그린다. 직접 그린 아이콘은 쓰지 않는다. */
export function Icon({
	icon: Glyph,
	size = "md",
	soft = false,
	spin = false,
}: {
	icon: LucideIcon;
	size?: IconSize;
	/** 옆 글자보다 흐리게(`ink-soft`) 그린다. 버튼 안의 `∨`를 흐리게 할 때 감싸지 않고 이것을 쓴다. */
	soft?: boolean;
	/** 저장·불러오기 진행 아이콘 회전. */
	spin?: boolean;
}) {
	return (
		<Glyph
			data-slot="icon"
			data-size={size}
			className={cn("shrink-0", SIZES[size], soft && "text-ink-soft", spin && "motion-safe:animate-spin")}
			strokeWidth={1.75}
			aria-hidden="true"
		/>
	);
}
