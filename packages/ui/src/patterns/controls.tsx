import type { ComponentProps } from "react";
import { focusRing } from "../lib/utils.ts";

// 켜고 끄는 머리 줄 버튼(글 설정 · 서식 막대).

export interface ToggleButtonProps extends Omit<ComponentProps<"button">, "className" | "style" | "type"> {
	pressed: boolean;
	/** 버튼 크기. 기본 `"md"`(32px), `"sm"`(28px 서식 막대 등). */
	size?: "sm" | "md";
	/** 아이콘만 넣을 때 정사각형으로 맞춘다. */
	iconOnly?: boolean;
}

/**
 * 켜고 끄는 버튼(`글 설정` · 서식 막대). 꺼져 있을 때는 투명 바탕(hover에만 배경), 켜지면 selected 바탕과 ink 아이콘으로 선다.
 */
export function ToggleButton({ pressed, size = "md", iconOnly = false, children, ...props }: ToggleButtonProps) {
	const sizing =
		size === "sm"
			? iconOnly
				? "size-7 justify-center rounded-control [&_svg]:size-3.5"
				: "h-7 rounded-control px-label-2.5 text-type-label [&_svg]:size-3.5"
			: iconOnly
				? "size-8 justify-center rounded-control [&_svg]:size-4"
				: "h-8 rounded-control px-label-3 text-type-control [&_svg]:size-4";
	return (
		<button
			type="button"
			aria-pressed={pressed}
			{...props}
			className={`inline-flex flex-none cursor-pointer items-center border-0 bg-transparent font-sans font-semibold text-ink-soft outline-none transition-colors hover:bg-hover hover:text-ink aria-pressed:bg-selected aria-pressed:text-ink aria-pressed:hover:opacity-85 ${sizing} ${focusRing}`}
		>
			{children}
		</button>
	);
}
