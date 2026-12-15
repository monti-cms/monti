import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { AiMarked, describedBy } from "./ai-mark.tsx";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) switch. 36×20 원형 트랙, 16px 손잡이, 안쪽 여백 2px. 켜지면 primary(ink) 트랙에 on-primary 손잡이. AI가 제안한 값이면 이름 옆에 한 고리(AiMark)가 선다.

export interface SwitchProps
	extends Omit<ComponentProps<typeof SwitchPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** AI가 제안한 값이면 이름 옆에 한 고리가 선다. */
	ai?: boolean;
}

export function Switch({ label, ai, id, ...props }: SwitchProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const markId = ai ? `${controlId}-ai` : undefined;
	const control = (
		<SwitchPrimitive.Root
			id={controlId}
			data-slot="switch"
			className={cn(
				"peer group/switch relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-px outline-none transition-colors after:absolute after:inset-x-0 after:-inset-y-2",
				focusRing,
				"aria-invalid:tone-danger aria-invalid:border-danger-line data-disabled:cursor-not-allowed data-checked:bg-primary data-unchecked:bg-fill-hover aria-invalid:data-unchecked:bg-danger-soft",
				!label && "data-disabled:opacity-40",
			)}
			{...props}
			aria-describedby={describedBy(props["aria-describedby"], markId)}
		>
			<SwitchPrimitive.Thumb
				data-slot="switch-thumb"
				className="pointer-events-none block size-4 rounded-full bg-thumb ring-0 transition-transform data-checked:translate-x-4 data-unchecked:translate-x-0 group-data-checked/switch:bg-on-primary motion-reduce:transition-none"
			/>
		</SwitchPrimitive.Root>
	);
	return (
		<AiMarked markId={markId}>
			{label ? (
				<ChoiceLabel htmlFor={controlId} disabled={props.disabled}>
					{control}
					{label}
				</ChoiceLabel>
			) : (
				control
			)}
		</AiMarked>
	);
}
