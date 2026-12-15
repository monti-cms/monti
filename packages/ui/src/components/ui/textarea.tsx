import { Field as FieldPrimitive } from "@base-ui/react/field";
import type { ComponentProps } from "react";
import { cn, fieldFocus, fieldInvalid } from "../../lib/utils.ts";

// shadcn/ui(base-nova) textarea. 내용만큼 자라고(field-sizing), 채운 면은 Input과 같다.
// Base UI Field 부품으로 그려, Field 안에 두면 라벨 · 도움말 · 오류가 이 칸에 이어진다.

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "className" | "style"> {
	/** 모양. 기본 `"filled"`, 본문 제목 입력에는 테두리 없는 `"title"`을 쓴다. */
	variant?: "filled" | "title";
}

export function Textarea({ variant = "filled", ...props }: TextareaProps) {
	return (
		<FieldPrimitive.Control
			data-slot="textarea"
			data-variant={variant}
			className={
				variant === "title"
					? cn(
							"field-sizing-content block w-full resize-none break-keep border-0 bg-transparent p-0 font-sans text-ink text-type-prose-h1 outline-none placeholder:text-ink-soft disabled:cursor-not-allowed disabled:opacity-40",
							"focus-visible:outline-none",
						)
					: cn(
							"field-sizing-content flex min-h-21 w-full resize-none rounded-control border border-transparent bg-fill px-3.5 py-2.5 text-ink text-type-body outline-none transition-colors placeholder:font-normal placeholder:text-ink-soft hover:not-focus-visible:bg-fill-hover",
							fieldFocus,
							fieldInvalid,
							"disabled:cursor-not-allowed disabled:opacity-40",
						)
			}
			render={<textarea />}
			// Base UI는 Control의 속성을 input 기준으로만 적어 두었고, 실제로는 render로 준 textarea에 그대로 넘긴다.
			{...(props as ComponentProps<typeof FieldPrimitive.Control>)}
		/>
	);
}
