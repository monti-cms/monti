import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { AiMark } from "../../primitives/ai.tsx";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) switch. 36×20 원형 트랙, 16px 손잡이, 안쪽 여백 2px.

export interface SwitchProps
	extends Omit<ComponentProps<typeof SwitchPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** AI가 바꾼 값이면 라벨 뒤에 말랑별이 선다. */
	ai?: boolean;
}

export function Switch({ label, ai, ...props }: SwitchProps) {
	const control = (
		<SwitchPrimitive.Root
			data-slot="switch"
			className={cn(
				"peer group/switch relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-px outline-none transition-all after:absolute after:-inset-x-3 after:-inset-y-2",
				focusRing,
				"aria-invalid:border-error data-disabled:cursor-not-allowed data-checked:bg-primary data-unchecked:bg-chip",
				!label && "data-disabled:opacity-40",
			)}
			{...props}
		>
			<SwitchPrimitive.Thumb
				data-slot="switch-thumb"
				className="pointer-events-none block size-4 rounded-full bg-thumb ring-0 transition-transform data-checked:translate-x-4 data-unchecked:translate-x-0 motion-reduce:transition-none"
			/>
		</SwitchPrimitive.Root>
	);
	return label ? (
		<ChoiceLabel disabled={props.disabled}>
			{control}
			{label}
			{ai ? <AiMark /> : null}
		</ChoiceLabel>
	) : (
		control
	);
}
