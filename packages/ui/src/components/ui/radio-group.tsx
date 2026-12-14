import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) radio-group(RadioGroup · RadioGroupItem). 18px 원, 켜지면 primary(ink) 테두리와 가운데 점. AI가 고른 값이면 브랜드 색이다.

export function RadioGroup(props: Omit<ComponentProps<typeof RadioGroupPrimitive>, "className" | "style">) {
	return <RadioGroupPrimitive data-slot="radio-group" className="flex flex-col gap-2.5" {...props} />;
}

export interface RadioProps
	extends Omit<ComponentProps<typeof RadioPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** AI가 고른 값 표시 속성. */
	ai?: boolean;
}

export function Radio({ label, ai, id, ...props }: RadioProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	return (
		<ChoiceLabel htmlFor={controlId} disabled={props.disabled}>
			<RadioPrimitive.Root
				id={controlId}
				data-slot="radio-group-item"
				data-ai={ai || undefined}
				className={cn(
					"group/radio-group-item peer relative flex aspect-square size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-[length:var(--monti-stroke-control)] border-line-strong bg-block outline-none transition-colors after:absolute after:-inset-x-3 after:-inset-y-2",
					focusRing,
					"aria-invalid:tone-danger aria-invalid:border-danger-line aria-invalid:not-data-checked:bg-danger-soft data-ai:data-checked:border-brand data-disabled:cursor-not-allowed data-checked:border-primary",
				)}
				{...props}
			>
				<RadioPrimitive.Indicator
					data-slot="radio-group-indicator"
					className="flex size-2 items-center justify-center rounded-full bg-primary group-data-ai/radio-group-item:bg-brand"
				/>
			</RadioPrimitive.Root>
			{label}
		</ChoiceLabel>
	);
}
