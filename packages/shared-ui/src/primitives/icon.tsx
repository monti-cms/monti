import type { LucideIcon } from "lucide-react";

export type IconSize = "sm" | "md" | "lg";

/** Lucide 아이콘을 한 굵기(1.75)·한 크기 규칙으로 그린다. 직접 그린 아이콘은 쓰지 않는다. */
export function Icon({ icon: Glyph, size = "md", filled }: { icon: LucideIcon; size?: IconSize; filled?: boolean }) {
	return (
		<Glyph
			className="monti-icon"
			data-size={size}
			strokeWidth={1.75}
			fill={filled ? "currentColor" : "none"}
			aria-hidden="true"
		/>
	);
}
