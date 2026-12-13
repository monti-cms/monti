import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) checkbox. 18px 정사각, 채운 면 위 1.5px 테두리. 사람이 켜면 먹색, AI가 켜면 다홍으로 찬다.

export interface CheckboxProps
	extends Omit<ComponentProps<typeof CheckboxPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** 팝오버·메뉴 행 안에서 라벨 클릭 영역을 행 전체로 넓힌다. */
	fullWidth?: boolean;
	/** AI가 바꾼 값이면 먹색 대신 다홍으로 찬다. */
	ai?: boolean;
}

export function Checkbox({ label, fullWidth = false, ai, id, ...props }: CheckboxProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const box = (
		<CheckboxPrimitive.Root
			id={controlId}
			data-slot="checkbox"
			data-ai={ai || undefined}
			className={cn(
				"peer relative flex size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-xs border-[1.5px] border-control-ring bg-field text-on-primary outline-none transition-colors after:absolute after:-inset-1.5",
				focusRing,
				"aria-invalid:border-error data-disabled:cursor-not-allowed data-checked:border-ink data-indeterminate:border-ink data-checked:bg-ink data-indeterminate:bg-ink",
				"data-ai:data-checked:border-brand-eye data-ai:data-indeterminate:border-brand-eye data-ai:data-checked:bg-brand-eye data-ai:data-indeterminate:bg-brand-eye data-ai:text-on-brand",
				// 라벨이 있으면 라벨 묶음이 통째로 흐려지므로 상자는 따로 흐리지 않는다.
				!label && "data-disabled:opacity-40",
			)}
			{...props}
		>
			<CheckboxPrimitive.Indicator
				data-slot="checkbox-indicator"
				keepMounted={false}
				className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
			>
				{props.indeterminate ? <MinusIcon strokeWidth={1.75} /> : <CheckIcon strokeWidth={1.75} />}
			</CheckboxPrimitive.Indicator>
		</CheckboxPrimitive.Root>
	);
	return label ? (
		<ChoiceLabel htmlFor={controlId} disabled={props.disabled} fullWidth={fullWidth}>
			{box}
			{label}
		</ChoiceLabel>
	) : (
		box
	);
}
