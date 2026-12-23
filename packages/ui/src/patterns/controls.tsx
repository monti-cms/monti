import type { ComponentProps } from "react";
import { focusRing } from "../lib/utils.ts";

// 켜고 끄는 머리 줄 버튼(글 설정 · 서식 막대).

type ControlSize = "xs" | "sm" | "md";

const SIZING: Record<ControlSize, { icon: string; text: string }> = {
	xs: {
		icon: "size-6 justify-center rounded-control [&_svg]:size-3.5",
		text: "h-6 rounded-control px-label-2 text-type-caption [&_svg]:size-3.5",
	},
	sm: {
		icon: "size-7 justify-center rounded-control [&_svg]:size-3.5",
		text: "h-7 rounded-control px-label-2.5 text-type-label [&_svg]:size-3.5",
	},
	md: {
		icon: "size-8 justify-center rounded-control [&_svg]:size-4",
		text: "h-8 rounded-control px-label-3 text-type-control [&_svg]:size-4",
	},
};

export interface ToggleButtonProps extends Omit<ComponentProps<"button">, "className" | "style" | "type"> {
	pressed: boolean;
	/** 버튼 크기. 기본 `"md"`(32px), `"sm"`(28px 서식 막대 · 원문 머리 등), `"xs"`(24px). */
	size?: ControlSize;
	/** 아이콘만 넣을 때 정사각형으로 맞춘다. */
	iconOnly?: boolean;
}

/**
 * 켜고 끄는 버튼(`글 설정` · 서식 막대). 꺼져 있을 때는 투명 바탕(hover에만 배경), 켜지면 selected 바탕과 ink 아이콘으로 선다.
 * 떠 있는 판(`popover`) 위에서는 어두운 화면의 `selected`가 판과 같은 색이라, 판에서 2단계 떨어진 `fill-hover`를 쓴다(`BAR_BUTTON`과 같다).
 */
export function ToggleButton({ pressed, size = "md", iconOnly = false, children, ...props }: ToggleButtonProps) {
	const sizing = SIZING[size][iconOnly ? "icon" : "text"];
	return (
		<button
			type="button"
			aria-pressed={pressed}
			{...props}
			className={`state-layer inline-flex flex-none cursor-pointer items-center border-0 bg-transparent font-sans font-semibold text-ink-soft outline-none hover:text-ink aria-pressed:bg-selected in-data-[monti-surface=popover]:aria-pressed:bg-fill-hover aria-pressed:text-ink ${sizing} ${focusRing}`}
		>
			{children}
		</button>
	);
}
