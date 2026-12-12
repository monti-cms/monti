import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import type { ReactNode } from "react";
import { cn, focusRing } from "../lib/utils.ts";

export interface SegmentedOption {
	value: string;
	label: ReactNode;
}

export interface SegmentedControlProps {
	/** 2~4개의 짧은 보기. */
	options: readonly SegmentedOption[];
	value?: string;
	defaultValue?: string;
	onValueChange?: (value: string) => void;
	disabled?: boolean;
	"aria-label": string;
}

/**
 * 서로 배타적인 보기 전환(`시스템 | 밝게 | 어둡게`). Base UI RadioGroup이라 화살표 키로 옮겨 다닌다.
 * 툴바·액션 계열은 전부 알약(`rounded-full`) 규칙을 따른다.
 */
export function SegmentedControl({ options, onValueChange, ...props }: SegmentedControlProps) {
	return (
		<RadioGroupPrimitive
			data-slot="segmented-control"
			className="inline-grid h-8 auto-cols-fr grid-flow-col rounded-full bg-field p-0.75"
			{...props}
			onValueChange={(next) => {
				if (typeof next === "string") onValueChange?.(next);
			}}
		>
			{options.map((option) => (
				<RadioPrimitive.Root
					key={option.value}
					value={option.value}
					data-slot="segmented-control-item"
					className={cn(
						"inline-flex cursor-pointer items-center justify-center rounded-full px-3 font-medium text-label text-type-control outline-none hover:text-ink",
						focusRing,
						"data-disabled:pointer-events-none data-checked:bg-segment-active data-checked:font-semibold data-checked:text-ink data-disabled:opacity-40",
					)}
				>
					{option.label}
				</RadioPrimitive.Root>
			))}
		</RadioGroupPrimitive>
	);
}
