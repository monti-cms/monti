import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { ChoiceLabel } from "./choice-label.tsx";

// shadcn/ui(base-nova) checkbox. 16px 정사각(rounded-mark), 1.5px line-strong 테두리. 켜지면 primary(ink)로 차고, AI가 고른 값이면 브랜드 색으로 찬다.

export interface CheckboxProps
	extends Omit<ComponentProps<typeof CheckboxPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** 팝오버·메뉴 행 안에서 라벨 클릭 영역을 행 전체로 넓힌다. */
	fullWidth?: boolean;
	/** AI가 바꾼 값 표시 속성. */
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
				"peer relative flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-mark border-[length:var(--monti-stroke-control)] border-line-strong bg-block text-on-primary outline-none transition-colors after:absolute after:-inset-1.5",
				focusRing,
				"aria-invalid:tone-danger aria-invalid:border-danger-line aria-invalid:not-data-checked:not-data-indeterminate:bg-danger-soft data-ai:data-checked:border-brand data-ai:data-checked:bg-brand data-ai:data-checked:text-on-brand data-disabled:cursor-not-allowed data-checked:border-primary data-indeterminate:border-primary data-checked:bg-primary data-indeterminate:bg-primary",
				// 라벨이 있으면 라벨 묶음이 통째로 흐려지므로 상자는 따로 흐리지 않는다.
				!label && "data-disabled:opacity-40",
			)}
			{...props}
		>
			<CheckboxPrimitive.Indicator
				data-slot="checkbox-indicator"
				keepMounted={false}
				className="grid place-content-center text-current transition-none [&>svg]:size-3"
			>
				{props.indeterminate ? <MinusIcon strokeWidth={2.75} /> : <CheckIcon strokeWidth={2.75} />}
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
