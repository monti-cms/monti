import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) switch. 36×20 원형 트랙, 16px 손잡이, 안쪽 여백 2px. 사람이 켜면 먹색, AI가 켜면 다홍 트랙.

export interface SwitchProps
	extends Omit<ComponentProps<typeof SwitchPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** AI가 바꾼 값이면 먹색 대신 다홍 트랙이 된다. */
	ai?: boolean;
}

export function Switch({ label, ai, id, ...props }: SwitchProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const control = (
		<SwitchPrimitive.Root
			id={controlId}
			data-slot="switch"
			data-ai={ai || undefined}
			className={cn(
				"peer group/switch relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-px outline-none transition-all after:absolute after:-inset-x-3 after:-inset-y-2",
				focusRing,
				"aria-invalid:border-error data-ai:data-checked:bg-brand-eye data-disabled:cursor-not-allowed data-checked:bg-ink data-unchecked:bg-chip",
				!label && "data-disabled:opacity-40",
			)}
			{...props}
		>
			<SwitchPrimitive.Thumb
				data-slot="switch-thumb"
				className="pointer-events-none block size-4 rounded-full bg-thumb ring-0 transition-transform data-checked:translate-x-4 data-unchecked:translate-x-0 data-checked:bg-on-primary group-data-ai/switch:data-checked:bg-thumb motion-reduce:transition-none"
			/>
		</SwitchPrimitive.Root>
	);
	return label ? (
		<ChoiceLabel htmlFor={controlId} disabled={props.disabled}>
			{control}
			{label}
		</ChoiceLabel>
	) : (
		control
	);
}
