import type { ComponentProps, ReactNode } from "react";
import { type ButtonVariant, buttonVariants, type ControlSize } from "../components/ui/button.tsx";

export interface ButtonLinkProps extends Omit<ComponentProps<"a">, "children" | "className" | "style"> {
	href: string;
	variant?: ButtonVariant;
	size?: ControlSize;
	/** 아이콘만 있는 정사각 버튼. 이름은 aria-label로 준다. */
	iconOnly?: boolean;
	children: ReactNode;
}

/** 버튼 모양의 링크. 누르면 다른 화면으로 가는 일에 쓴다(새 탭으로 열기 · 주소 복사가 그대로 된다). 그 자리에서 하는 일은 `Button`이다. */
export function ButtonLink({
	variant = "secondary",
	size = "md",
	iconOnly = false,
	children,
	...props
}: ButtonLinkProps) {
	return (
		<a
			data-slot="button-link"
			data-variant={variant}
			data-size={size}
			data-icon-only={iconOnly || undefined}
			className={`no-underline ${buttonVariants({ variant, size, iconOnly })}`}
			{...props}
		>
			{children}
		</a>
	);
}
