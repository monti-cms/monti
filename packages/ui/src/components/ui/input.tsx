import { Input as InputPrimitive } from "@base-ui/react/input";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn, fieldFocus } from "../../lib/utils.ts";

// shadcn/ui(base-nova) input. 테두리 대신 채운 면(field)이고, 높이·모서리는 Button과 같은 단계를 쓴다.

export type FieldSize = "sm" | "md" | "lg";

/** 입력칸 모양. 비밀 값 칸처럼 입력칸 묶음 안의 칸도 같은 모양에서 시작한다. */
export const inputVariants = cva(
	[
		"w-full min-w-0 border border-transparent bg-field py-1 text-type-menu text-ink transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:font-medium file:text-ink placeholder:font-normal placeholder:text-muted hover:not-focus-visible:bg-field-hover",
		fieldFocus,
		"disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:bg-error/10 dark:aria-invalid:bg-error/15 data-ai:text-ai-text",
	],
	{
		variants: {
			size: {
				sm: "h-7 rounded-control-sm px-2 text-type-chip",
				md: "h-8 rounded-md px-2.5",
				lg: "h-9 rounded-lg px-3 text-type-body",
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
