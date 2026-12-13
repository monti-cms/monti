import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import type { ReactNode } from "react";
import { cn, focusRing } from "../lib/utils.ts";

export interface SegmentedOption {
	value: string;
	label: ReactNode;
	/** 아이콘만 넣었을 때 스크린 리더 · 툴팁용 이름. */
	ariaLabel?: string;
}

export interface SegmentedControlProps {
	/** 2~4개의 짧은 보기. */
	options: readonly SegmentedOption[];
	value?: string;
	defaultValue?: string;
	onValueChange?: (value: string) => void;
	/** 높이 단계. 아이콘 전용 컴팩트 바는 `"sm"`(28px), 글자 바는 `"md"`(32px). */
	size?: "sm" | "md";
	/** 아이콘 전용 보기 전환. 각 항목을 정원형(`size-6` / `size-6.5`)으로 맞춘다. */
	iconOnly?: boolean;
	disabled?: boolean;
	"aria-label": string;
}

/**
 * 서로 배타적인 보기 전환(`시스템 | 밝게 | 어둡게`). Base UI RadioGroup이라 화살표 키로 옮겨 다닌다.
 * 툴바·액션 계열은 전부 알약(`rounded-full`) 규칙을 따른다.
 */
export function SegmentedControl({
	options,
	onValueChange,
	size = "md",
	iconOnly = false,
	...props
}: SegmentedControlProps) {
	return (
		<RadioGroupPrimitive
			data-slot="segmented-control"
			data-size={size}
			className={cn(
				"inline-grid h-8 auto-cols-fr grid-flow-col items-center rounded-full bg-field p-0.75 data-[size=sm]:h-7.5 data-[size=sm]:p-0.5",
				iconOnly && "gap-0.5",
			)}
			{...props}
			onValueChange={(next) => {
				if (typeof next === "string") onValueChange?.(next);
			}}
		>
			{options.map((option) => (
				<RadioPrimitive.Root
					key={option.value}
					value={option.value}
					aria-label={option.ariaLabel}
					title={option.ariaLabel}
					data-slot="segmented-control-item"
					className={cn(
						"inline-flex cursor-pointer items-center justify-center rounded-full font-medium text-label text-type-control outline-none hover:text-ink",
						iconOnly ? "size-6.5 px-0" : "h-full in-data-[size=sm]:px-2 px-3",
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
