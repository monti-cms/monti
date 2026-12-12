import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) radio-group(RadioGroup · RadioGroupItem). 18px 원, 켜지면 다홍 테두리와 가운데 다홍 점.

export function RadioGroup(props: Omit<ComponentProps<typeof RadioGroupPrimitive>, "className" | "style">) {
	return <RadioGroupPrimitive data-slot="radio-group" className="flex flex-col gap-2.5" {...props} />;
}

export interface RadioProps
	extends Omit<ComponentProps<typeof RadioPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
}

export function Radio({ label, ...props }: RadioProps) {
	return (
		<ChoiceLabel disabled={props.disabled}>
			<RadioPrimitive.Root
				data-slot="radio-group-item"
				className={cn(
					"group/radio-group-item peer relative flex aspect-square size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-control-ring bg-field outline-none after:absolute after:-inset-x-3 after:-inset-y-2",
					focusRing,
					"aria-invalid:border-error data-disabled:cursor-not-allowed data-checked:border-primary",
				)}
				{...props}
			>
				<RadioPrimitive.Indicator
					data-slot="radio-group-indicator"
					className="flex size-2 items-center justify-center rounded-full bg-primary"
				/>
			</RadioPrimitive.Root>
			{label}
		</ChoiceLabel>
	);
}
