import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Children, type ComponentProps, isValidElement, type ReactNode } from "react";
import { cn, focusRing } from "../../lib/utils.ts";

// shadcn/ui(base-nova) button. 곡선 모서리(control) · 남색 주요 버튼 · 빨간 브랜드 버튼(새 글 · 발행하기만) · 소프트 벽돌 위험 버튼.

export type ButtonVariant = "primary" | "brand" | "secondary" | "quiet" | "danger";
export type ControlSize = "xs" | "sm" | "md" | "lg";

/** 버튼 모양. 입력칸 안 버튼처럼 ui 안의 다른 부품도 같은 모양을 쓴다. */
export const buttonVariants = cva(
	[
		"group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-transparent font-semibold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-150 ease-out outline-none select-none motion-reduce:transition-none",
		focusRing,
		"active:not-aria-[haspopup]:scale-[0.98] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:not-aria-busy:opacity-40 aria-busy:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	],
	{
		variants: {
			variant: {
				primary: "bg-primary font-bold text-on-primary hover:bg-primary-hover aria-expanded:bg-primary-hover",
				brand: "bg-brand font-bold text-on-brand hover:bg-brand-hover aria-expanded:bg-brand-hover",
				secondary: "bg-fill text-ink hover:bg-fill-hover aria-expanded:bg-fill-hover",
				quiet:
					"bg-transparent text-ink-soft hover:bg-hover hover:text-ink aria-expanded:bg-hover aria-expanded:text-ink",
				danger: "bg-danger-soft text-danger hover:bg-danger-hover aria-expanded:bg-danger-hover",
			},
			size: {
				xs: "h-6 rounded-control px-2 text-type-caption",
				sm: "h-7 rounded-control px-2.5 text-type-label",
				md: "h-8 rounded-control px-3 text-type-control",
				lg: "h-10 rounded-control px-4 text-type-control",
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
			{ iconOnly: true, size: "lg", className: "w-10" },
			{ iconOnly: true, variant: "secondary", className: "text-ink-soft hover:text-ink" },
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

const OPTICAL_START: Record<ControlSize, string> = {
	xs: "ps-1.5",
	sm: "ps-2",
	md: "ps-2.5",
	lg: "ps-3",
};

const OPTICAL_END: Record<ControlSize, string> = {
	xs: "pe-1.5",
	sm: "pe-2",
	md: "pe-2.5",
	lg: "pe-3",
};

function isIconNode(node: ReactNode): boolean {
	if (!isValidElement(node)) return false;
	if (node.type === "svg") return true;
	const props = node.props as { children?: ReactNode; icon?: unknown; "data-slot"?: string };
	if (props["data-slot"] === "icon" || props["data-slot"] === "spinner") return true;
	if (typeof node.type !== "string" && props.icon !== undefined && props.children === undefined) return true;
	if (node.type === "span" && props.children !== undefined) {
		const inner = Children.toArray(props.children);
		return inner.length === 1 && isIconNode(inner[0]);
	}
	return false;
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
	const items = iconOnly ? [] : Children.toArray(children);
	const hasLeadingIcon = !iconOnly && (loading || (items.length > 0 && isIconNode(items[0])));
	const hasTrailingIcon = !iconOnly && items.length > 0 && isIconNode(items.at(-1));

	return (
		<ButtonPrimitive
			data-slot="button"
			data-variant={variant}
			data-size={size}
			data-icon-only={iconOnly || undefined}
			aria-busy={loading || undefined}
			type={type}
			disabled={disabled || loading}
			className={cn(
				buttonVariants({ variant, size, iconOnly }),
				hasLeadingIcon && OPTICAL_START[size],
				hasTrailingIcon && OPTICAL_END[size],
			)}
			{...props}
		>
			{loading ? (
				<LoaderCircle data-slot="spinner" className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
			) : null}
			{children}
		</ButtonPrimitive>
	);
}
