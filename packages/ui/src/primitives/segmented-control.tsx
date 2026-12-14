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
	/** 높이 단계. 사이드바 테마 전환은 `"sm"`(32px), 기본 `"md"`(36px), 목록 머리 툴바는 `"lg"`(40px). */
	size?: "sm" | "md" | "lg";
	/** 아이콘 전용 보기 전환. */
	iconOnly?: boolean;
	/** 부모 가로 폭을 꽉 채워 균등 분배(사이드바 하단 테마 전환 등). */
	fullWidth?: boolean;
	disabled?: boolean;
	"aria-label": string;
}

/**
 * 서로 배타적인 보기 전환(`시스템 | 밝게 | 어둡게`, `목록 | 시트`). Base UI RadioGroup이라 화살표 키로 옮겨 다닌다.
 * 바깥 트랙은 control 모서리, 고른 칸은 selected 채움이다.
 */
export function SegmentedControl({
	options,
	onValueChange,
	size = "md",
	iconOnly = false,
	fullWidth = false,
	...props
}: SegmentedControlProps) {
	return (
		<RadioGroupPrimitive
			data-slot="segmented-control"
			data-size={size}
			className={cn(
				"auto-cols-fr grid-flow-col items-center gap-0.5 rounded-control bg-fill p-0.75",
				fullWidth ? "grid w-full" : "inline-grid",
				size === "sm" && "h-8",
				size === "md" && "h-9",
				size === "lg" && "h-10",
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
						"inline-flex h-full cursor-pointer items-center justify-center font-medium text-ink-soft text-type-label outline-none transition-colors hover:text-ink",
						// 바깥이 옆 버튼과 같은 control 모서리라 안쪽은 control − 여백(p-0.75)이다.
						"rounded-inside-0.75",
						iconOnly ? (fullWidth ? "px-0" : size === "lg" ? "w-9 px-0" : "w-7.5 px-0") : "px-3",
						focusRing,
						"data-disabled:pointer-events-none data-checked:bg-selected data-checked:font-bold data-checked:text-ink data-disabled:opacity-40",
					)}
				>
					{option.label}
				</RadioPrimitive.Root>
			))}
		</RadioGroupPrimitive>
	);
}
