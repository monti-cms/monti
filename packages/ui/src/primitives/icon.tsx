import type { LucideIcon } from "lucide-react";

export type IconSize = "sm" | "md" | "lg";

const SIZES: Record<IconSize, string> = { sm: "size-3.5", md: "size-4", lg: "size-5" };

/** Lucide 아이콘을 한 굵기(1.75)·한 크기 규칙(14 · 16 · 20px)으로 그린다. 직접 그린 아이콘은 쓰지 않는다. */
export function Icon({ icon: Glyph, size = "md" }: { icon: LucideIcon; size?: IconSize }) {
	return (
		<Glyph
			data-slot="icon"
			data-size={size}
			className={`${SIZES[size]} shrink-0`}
			strokeWidth={1.75}
			aria-hidden="true"
		/>
	);
}
