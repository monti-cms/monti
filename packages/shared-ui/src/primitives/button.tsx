import type { ComponentProps, ReactNode } from "react";
import { cx } from "../lib/cx.ts";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
export type ControlSize = "xs" | "sm" | "md" | "lg";

export interface ButtonProps extends Omit<ComponentProps<"button">, "children"> {
	variant?: ButtonVariant;
	size?: ControlSize;
	/** 돌고 있는 표시를 앞에 두고 눌리지 않게 한다. */
	loading?: boolean;
	/** 아이콘만 있는 정사각 버튼. 이름은 aria-label로 준다. */
	iconOnly?: boolean;
	children?: ReactNode;
}

export function Button({
	variant = "secondary",
	size = "md",
	loading = false,
	iconOnly = false,
	type = "button",
	className,
	children,
	disabled,
	...rest
}: ButtonProps) {
	return (
		<button
			{...rest}
			type={type}
			className={cx("monti-button", className)}
			data-variant={variant}
			data-size={size}
			data-icon-only={iconOnly || undefined}
			aria-busy={loading || undefined}
			disabled={disabled || loading}
		>
			{loading ? <span className="monti-spinner" aria-hidden="true" /> : null}
			{children}
		</button>
	);
}
