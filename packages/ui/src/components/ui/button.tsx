import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing } from "../../lib/utils.ts";

// shadcn/ui(base-nova) button. 곡선 모서리(control) · 남색 주요 버튼 · 빨간 브랜드 버튼(새 글 · 발행하기만) · 빨간 글자만 쓰는 위험 버튼.
// 높이는 넷: md 32(기본) · sm 28(카드 · 막대 안) · xs 24(표 줄 안 아이콘) · 2xs 20(16px 라벨 줄 안 보조 단추). 2xs의 누르는 곳(`::after`)은 테두리(1px) 안쪽에서 4px씩 넓혀 26px다.

export type ButtonVariant = "primary" | "brand" | "secondary" | "quiet" | "danger";
export type ControlSize = "2xs" | "xs" | "sm" | "md";

/** 버튼 모양. 입력칸 안 버튼처럼 ui 안의 다른 부품도 같은 모양을 쓴다. */
export const buttonVariants = cva(
	[
		"group/button state-layer inline-flex shrink-0 cursor-pointer items-center justify-center border border-transparent font-semibold whitespace-nowrap transition-[--state-layer,color,background-color,border-color,box-shadow,opacity] duration-150 ease-out outline-none select-none motion-reduce:transition-none",
		focusRing,
		"disabled:pointer-events-none disabled:not-aria-busy:opacity-40 aria-disabled:pointer-events-none aria-disabled:not-aria-busy:opacity-40 aria-busy:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	],
	{
		variants: {
			variant: {
				primary: "bg-primary font-bold text-on-primary",
				brand: "bg-brand font-bold text-on-brand state-layer-dark",
				secondary: "bg-fill text-ink",
				quiet: "bg-transparent text-ink-soft hover:text-ink aria-expanded:text-ink",
				danger: "bg-transparent text-danger",
			},
			size: {
				"2xs":
					"relative h-5 rounded-mark px-label-1.5 text-type-caption after:absolute after:inset-x-0 after:-inset-y-1",
				xs: "h-6 rounded-control px-label-2 text-type-caption",
				sm: "h-7 rounded-control px-label-2.5 text-type-label",
				md: "h-8 rounded-control px-label-3 text-type-control",
			},
			iconOnly: {
				true: "px-0",
				false: "",
			},
			alignStart: {
				true: "",
				false: "",
			},
		},
		compoundVariants: [
			{ iconOnly: true, size: "2xs", className: "w-5 after:-inset-1" },
			{ iconOnly: true, size: "xs", className: "w-6" },
			{ iconOnly: true, size: "sm", className: "w-7" },
			{ iconOnly: true, size: "md", className: "w-8" },
			{ alignStart: true, size: "2xs", className: "-ms-1.5" },
			{ alignStart: true, size: "xs", className: "-ms-2" },
			{ alignStart: true, size: "sm", className: "-ms-2.5" },
			{ alignStart: true, size: "md", className: "-ms-3" },
			{ iconOnly: true, variant: "secondary", className: "text-ink-soft hover:text-ink" },
		],
		defaultVariants: { variant: "secondary", size: "md", iconOnly: false, alignStart: false },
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
	/** 바탕 없는 버튼(`quiet`)이 구역의 첫 줄에 홀로 설 때, 상자가 아니라 글자를 왼쪽 끝에 맞춘다. 왼쪽에 안쪽 여백만큼 빈자리가 있어야 한다. */
	alignStart?: boolean;
	children?: ReactNode;
}

export function Button({
	variant = "secondary",
	size = "md",
	loading = false,
	iconOnly = false,
	alignStart = false,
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
			className={cn(buttonVariants({ variant, size, iconOnly, alignStart }))}
			{...props}
		>
			{loading ? (
				<LoaderCircle data-slot="spinner" className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
			) : null}
			{children}
		</ButtonPrimitive>
	);
}
