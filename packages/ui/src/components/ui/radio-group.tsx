import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { AiMarked, describedBy } from "./ai-mark.tsx";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) radio-group(RadioGroup · RadioGroupItem). 18px 원, 켜지면 primary(ink) 테두리와 가운데 점. AI가 제안한 값이면 이름 옆에 한 고리(AiMark)가 선다.

export function RadioGroup(props: Omit<ComponentProps<typeof RadioGroupPrimitive>, "className" | "style">) {
	return <RadioGroupPrimitive data-slot="radio-group" className="flex flex-col gap-2.5" {...props} />;
}

export interface RadioProps
	extends Omit<ComponentProps<typeof RadioPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** AI가 제안한 값이면 이름 옆에 한 고리가 선다. */
	ai?: boolean;
}

export function Radio({ label, ai, id, ...props }: RadioProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const markId = ai ? `${controlId}-ai` : undefined;
	return (
		<AiMarked markId={markId}>
			<ChoiceLabel htmlFor={controlId} disabled={props.disabled}>
				<RadioPrimitive.Root
					id={controlId}
					data-slot="radio-group-item"
					className={cn(
						"peer relative flex aspect-square size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-[length:var(--monti-stroke-control)] border-line-strong bg-block outline-none transition-colors after:absolute after:-inset-x-3 after:-inset-y-2",
						focusRing,
						"aria-invalid:tone-danger aria-invalid:border-danger-line aria-invalid:not-data-checked:bg-danger-soft data-disabled:cursor-not-allowed data-checked:border-primary",
					)}
					{...props}
					aria-describedby={describedBy(props["aria-describedby"], markId)}
				>
					<RadioPrimitive.Indicator
						data-slot="radio-group-indicator"
						className="flex size-2 items-center justify-center rounded-full bg-primary"
					/>
				</RadioPrimitive.Root>
				{label}
			</ChoiceLabel>
		</AiMarked>
	);
}
