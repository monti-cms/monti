import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing } from "../../lib/utils.ts";

// shadcn/ui(base-nova) button. 색·높이·모서리·종류만 Monti로 바꿨다.

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
export type ControlSize = "xs" | "sm" | "md" | "lg";

/** 버튼 모양. 입력칸 안 버튼처럼 shared-ui 안의 다른 부품도 같은 모양을 쓴다. */
export const buttonVariants = cva(
	[
		"group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-transparent font-semibold whitespace-nowrap transition-all outline-none select-none",
		focusRing,
		"active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:not-aria-busy:opacity-40 aria-busy:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	],
	{
		variants: {
			variant: {
				primary: "bg-primary text-on-primary hover:bg-primary-hover aria-expanded:bg-primary-hover",
				secondary: "bg-button text-ink hover:bg-button-hover aria-expanded:bg-button-hover",
				quiet: "bg-transparent text-label hover:bg-hover hover:text-ink aria-expanded:bg-hover aria-expanded:text-ink",
				danger: "border-error bg-transparent text-error hover:bg-error/8",
			},
			size: {
				xs: "h-6 rounded-sm px-2 text-type-label",
				sm: "h-7 rounded-control-sm px-2.5 text-type-chip",
				md: "h-8 rounded-md px-3 text-type-control",
				lg: "h-9 rounded-lg px-3.5 text-type-body",
			},
			iconOnly: {
				true: "px-0",
				false: "",
			},
		},
		compoundVariants: [
			{ iconOnly: true, size: "xs", className: "w-6" },
			{ iconOnly: true, size: "sm", className: "w-7" },
			{ iconOnly: true, size: "md", className: "w-8" },
			{ iconOnly: true, size: "lg", className: "w-9" },
		],
		defaultVariants: { variant: "secondary", size: "md", iconOnly: false },
	},
);

export interface ButtonProps
	extends Omit<ComponentProps<typeof ButtonPrimitive>, "children" | "className" | "style" | "render"> {
	variant?: ButtonVariant;
	size?: ControlSize;
	/** 돌고 있는 표시를 앞에 두고 눌리지 않게 한다. 흐리게 하지 않는다. */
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
	children,
	disabled,
	...props
}: ButtonProps) {
	return (
		<ButtonPrimitive
			data-slot="button"
			data-variant={variant}
			data-size={size}
			data-icon-only={iconOnly || undefined}
			aria-busy={loading || undefined}
			type={type}
			disabled={disabled || loading}
			className={cn(buttonVariants({ variant, size, iconOnly }))}
			{...props}
		>
			{loading ? (
				<LoaderCircle data-slot="spinner" className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
			) : null}
			{children}
		</ButtonPrimitive>
	);
}
