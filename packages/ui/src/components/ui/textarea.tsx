import type { ComponentProps } from "react";
import { cn, fieldFocus } from "../../lib/utils.ts";

// shadcn/ui(base-nova) textarea. 내용만큼 자라고(field-sizing), 채운 면은 Input과 같다.

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "className" | "style"> {
	/** 모양. 기본 `"filled"`, 본문 제목 입력에는 테두리 없는 `"title"`을 쓴다. */
	variant?: "filled" | "title";
	/** AI가 채운 값이면 값 글자가 AI 색이 된다. */
	ai?: boolean;
}

export function Textarea({ variant = "filled", ai, ...props }: TextareaProps) {
	return (
		<textarea
			data-slot="textarea"
			data-variant={variant}
			data-ai={ai || undefined}
			className={
				variant === "title"
					? cn(
							"field-sizing-content block w-full resize-none break-keep border-0 bg-transparent p-0 font-sans text-ink text-type-prose-h1 outline-none placeholder:text-ink-soft disabled:cursor-not-allowed disabled:opacity-40",
							"focus-visible:outline-none data-ai:text-ai-text",
						)
					: cn(
							"field-sizing-content flex min-h-21 w-full rounded-control border border-transparent bg-fill px-3.5 py-2.5 text-ink text-type-body outline-none transition-colors placeholder:font-normal placeholder:text-ink-soft hover:not-focus-visible:bg-fill-hover",
							fieldFocus,
							"disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:bg-danger-soft aria-invalid:ring-[length:var(--monti-stroke-control)] aria-invalid:ring-danger aria-invalid:ring-inset data-ai:text-ai-text",
						)
			}
			{...props}
		/>
	);
}
