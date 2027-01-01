import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import type { ReactNode } from "react";
import { Tooltip } from "../components/ui/tooltip.tsx";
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
	/** 아이콘 전용 보기 전환. */
	iconOnly?: boolean;
	/** 부모 가로 폭을 꽉 채워 균등 분배(사이드바 하단 테마 전환 등). */
	fullWidth?: boolean;
	disabled?: boolean;
	"aria-label": string;
}

/**
 * 서로 배타적인 보기 전환(`시스템 | 밝게 | 어둡게`, `목록 | 시트`). Base UI RadioGroup이라 화살표 키로 옮겨 다닌다.
 * 높이는 옆 버튼과 같은 32px다. 바깥 트랙은 control 모서리의 채운 면, 고른 칸은 그 위에 놓인 판(block)이다.
 */
export function SegmentedControl({
	options,
	onValueChange,
	iconOnly = false,
	fullWidth = false,
	...props
}: SegmentedControlProps) {
	return (
		<RadioGroupPrimitive
			data-slot="segmented-control"
			className={cn(
				"h-8 auto-cols-fr grid-flow-col items-center gap-0.5 rounded-control bg-fill p-0.75",
				fullWidth ? "grid w-full" : "inline-grid",
			)}
			{...props}
			onValueChange={(next) => {
				if (typeof next === "string") onValueChange?.(next);
			}}
		>
			{options.map((option) => {
				const item = (
					<RadioPrimitive.Root
						key={option.value}
						value={option.value}
						aria-label={option.ariaLabel}
						data-slot="segmented-control-item"
						className={cn(
							"state-layer inline-flex h-full cursor-pointer items-center justify-center font-medium text-ink-soft text-type-label outline-none hover:text-ink",
							// 바깥이 옆 버튼과 같은 control 모서리라 안쪽은 control − 여백(p-0.75)이다.
							"rounded-inside-0.75",
							iconOnly ? (fullWidth ? "w-full px-0" : "w-7.5 px-0") : "px-3",
							focusRing,
							// 이미 고른 칸은 흰 판(`bg-block`) 위에 hover 덮개(`state-layer`)가 얹히면 트랙 색(`bg-fill`)과 섞여 사라지므로 덮개를 끈다.
							"data-disabled:pointer-events-none data-checked:cursor-default data-checked:bg-block data-checked:bg-none data-checked:font-bold data-checked:text-ink data-disabled:opacity-40",
						)}
					>
						{option.label}
					</RadioPrimitive.Root>
				);
				// `Tooltip.Trigger`를 `Radio.Root`에 직접 겹치면 Base UI 라디오의 roving `tabIndex`가 덮어씌워진다.
				// 겉 `<span>`에 툴팁을 달아 키보드 초점은 라디오가 그대로 관리하고, `focus` 버블링으로 말풍선도 열린다.
				return iconOnly && option.ariaLabel ? (
					<Tooltip key={option.value} label={option.ariaLabel}>
						<span className="inline-flex h-full w-full">{item}</span>
					</Tooltip>
				) : (
					item
				);
			})}
		</RadioGroupPrimitive>
	);
}
