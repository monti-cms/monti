import { Input as InputPrimitive } from "@base-ui/react/input";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn, fieldFocus } from "../../lib/utils.ts";

// shadcn/ui(base-nova) input. 테두리 대신 채운 면(fill)이고, 높이·모서리는 Button과 같은 단계를 쓴다.

export type FieldSize = "sm" | "md" | "lg";

/** 입력칸 모양. 비밀 값 칸처럼 입력칸 묶음 안의 칸도 같은 모양에서 시작한다. */
export const inputVariants = cva(
	[
		"w-full min-w-0 border border-transparent bg-fill py-1 text-type-menu text-ink transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:font-medium file:text-ink placeholder:font-normal placeholder:text-ink-soft hover:not-focus-visible:bg-fill-hover",
		fieldFocus,
		"disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:bg-danger-soft aria-invalid:ring-[length:var(--monti-stroke-control)] aria-invalid:ring-inset aria-invalid:ring-danger data-ai:text-ai-text",
	],
	{
		variants: {
			size: {
				sm: "h-7 rounded-control px-2.5 text-type-label",
				md: "h-8 rounded-control px-3",
				lg: "h-10 rounded-control px-3.5",
			},
		},
		defaultVariants: { size: "md" },
	},
);

export interface InputProps extends Omit<ComponentProps<typeof InputPrimitive>, "className" | "style" | "size"> {
	/** 컨트롤 높이 단계. Button과 같은 md(32px)가 기본이다. */
	size?: FieldSize;
	/** AI가 채운 값이면 값 글자가 AI 색이 된다. */
	ai?: boolean;
}

export function Input({ size = "md", ai, ...props }: InputProps) {
	return (
		<InputPrimitive
			data-slot="input"
			data-size={size}
			data-ai={ai || undefined}
			className={cn(inputVariants({ size }))}
			{...props}
		/>
	);
}
