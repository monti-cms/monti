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
 * 바깥 r11 · 여백 3px → 고른 칸 r8(동심원). 고른 칸은 그림자를 지니고, 초점 고리는 outline이라 그림자와 겹치지 않는다.
 */
export function SegmentedControl({ options, onValueChange, ...props }: SegmentedControlProps) {
	return (
		<RadioGroupPrimitive
			data-slot="segmented-control"
			className="inline-grid h-9 auto-cols-fr grid-flow-col rounded-lg bg-field p-0.75"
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
						"inline-flex cursor-pointer items-center justify-center rounded-control-sm px-3 font-medium text-label text-type-control outline-none hover:text-ink",
						focusRing,
						"data-disabled:pointer-events-none data-checked:bg-segment-active data-checked:font-semibold data-checked:text-ink data-disabled:opacity-40 data-checked:shadow-1",
					)}
				>
					{option.label}
				</RadioPrimitive.Root>
			))}
		</RadioGroupPrimitive>
	);
}
