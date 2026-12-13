import type { ComponentProps } from "react";
import { cn, fieldFocus } from "../../lib/utils.ts";

// shadcn/ui(base-nova) textarea. 내용만큼 자라고(field-sizing), 채운 면은 Input과 같다.

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "className" | "style"> {
	/** AI가 채운 값이면 값 글자가 AI 색이 된다. */
	ai?: boolean;
}

export function Textarea({ ai, ...props }: TextareaProps) {
	return (
		<textarea
			data-slot="textarea"
			data-ai={ai || undefined}
			className={cn(
				"field-sizing-content flex min-h-21 w-full rounded-lg border border-transparent bg-field px-3 py-2 text-ink text-type-body outline-none transition-colors placeholder:font-normal placeholder:text-muted hover:not-focus-visible:bg-field-hover",
				fieldFocus,
				"disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:bg-error/10 data-ai:text-ai-text dark:aria-invalid:bg-error/15",
			)}
			{...props}
		/>
	);
}
