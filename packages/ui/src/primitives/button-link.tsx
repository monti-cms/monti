import type { ComponentProps, ReactNode } from "react";
import { type ButtonVariant, buttonVariants, type ControlSize } from "../components/ui/button.tsx";

export interface ButtonLinkProps extends Omit<ComponentProps<"a">, "children" | "className" | "style"> {
	href: string;
	variant?: ButtonVariant;
	size?: ControlSize;
	children: ReactNode;
}

/** 버튼 모양의 링크. 누르면 다른 화면으로 가는 일에 쓴다(새 탭으로 열기 · 주소 복사가 그대로 된다). 그 자리에서 하는 일은 `Button`이다. */
export function ButtonLink({ variant = "secondary", size = "md", children, ...props }: ButtonLinkProps) {
	return (
		<a
			data-slot="button-link"
			data-variant={variant}
			data-size={size}
			className={`no-underline ${buttonVariants({ variant, size })}`}
			{...props}
		>
			{children}
		</a>
	);
}
