import { Toggle as BaseToggle } from "@base-ui/react/toggle";
import { ToggleGroup as BaseToggleGroup } from "@base-ui/react/toggle-group";
import type { ReactNode } from "react";

export interface SegmentedItem<T extends string> {
	value: T;
	/** 칸의 말. 아이콘만 든 칸은 `icon`과 `label`(화면 읽기 이름)을 함께 준다. */
	label: string;
	/** 아이콘만 든 칸(30px)의 아이콘. */
	icon?: ReactNode;
	disabled?: boolean;
}

export interface SegmentedProps<T extends string> {
	items: readonly SegmentedItem<T>[];
	value: T | null;
	onValueChange: (value: T) => void;
	/** `md` 32px · 13px(기본), `sm` 28px · 12px(필터 줄, 좁은 패널). */
	size?: "md" | "sm";
	/** `full`은 칸이 폭을 나눠 가지고, `fit`은 칸들만큼. 없으면 글자 칸은 `full`, 아이콘만 든 칸은 `fit`이다. */
	width?: "full" | "fit";
	/** 묶음의 화면 읽기 이름. */
	label: string;
	disabled?: boolean;
}

/** 몇 개 중 하나를 고르는 짧은 선택("모두 같음" / "언어마다" / "원문 따름"). 고른 칸은 다시 눌러도 비워지지 않는다. */
export function Segmented<T extends string>({
	items,
	value,
	onValueChange,
	size = "md",
	width,
	label,
	disabled,
}: SegmentedProps<T>) {
	return (
		<BaseToggleGroup
			className="mt-segmented"
			data-size={size}
			data-width={width ?? (items.every((item) => item.icon !== undefined) ? "fit" : "full")}
			aria-label={label}
			disabled={disabled}
			value={value === null ? [] : [value]}
			onValueChange={(next) => {
				const picked = next[0];
				if (picked !== undefined) onValueChange(picked as T);
			}}
		>
			{items.map((item) => (
				<BaseToggle
					key={item.value}
					className="mt-segment"
					value={item.value}
					disabled={item.disabled}
					data-icon={item.icon !== undefined || undefined}
					aria-label={item.icon !== undefined ? item.label : undefined}
				>
					{item.icon !== undefined ? <span className="mt-icon">{item.icon}</span> : item.label}
				</BaseToggle>
			))}
		</BaseToggleGroup>
	);
}
