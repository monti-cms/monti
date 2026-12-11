import type { ComponentType, SVGProps } from "react";

export type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number | string }>;
export interface IconProps {
	icon: IconComponent;
	size?: "xs" | "sm" | "md" | "lg";
	tone?: "inherit" | "muted" | "subtle" | "danger" | "warning" | "success";
	label?: string;
}

/** 버튼 밖에서 쓰는 장식 또는 이름 있는 아이콘이다. */
export function Icon({ icon: Glyph, size = "md", tone = "inherit", label }: IconProps) {
	return (
		<Glyph
			className="mt-glyph"
			data-size={size}
			data-tone={tone}
			aria-hidden={label ? undefined : true}
			aria-label={label}
			role={label ? "img" : undefined}
		/>
	);
}
