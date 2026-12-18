import type { ReactElement, ReactNode } from "react";
import { EditorButton, type EditorButtonProps } from "./editor-button.tsx";

export interface FloatingBarProps {
	/** 도구 막대의 접근성 이름(`글자 서식`, `이미지`). */
	label: string;
	/** `FloatingBarButton`과 `FloatingBarSeparator`. */
	children: ReactNode;
}

/** 글 위에 뜨는 한 줄짜리 도구 막대(서식 막대 · 블록 막대). 줄을 바꾸지 않고, 자리는 `Anchored`나 `BlockBarPlace`가 정한다. */
export function FloatingBar({ label, children }: FloatingBarProps) {
	return (
		<div
			data-slot="floating-bar"
			data-monti-surface="popover"
			role="toolbar"
			aria-label={label}
			className="inline-flex w-max items-center gap-0.5 rounded-around-1 bg-popover p-1 font-sans text-ink shadow-float"
		>
			{children}
		</div>
	);
}

/**
 * 막대 버튼의 모양. 링크 카드의 `열기`처럼 버튼이 아닌 요소도 같은 모양을 쓴다. 켜짐만 바탕색을 가진다: 어두운 화면에서
 * `selected`는 떠 있는 판과 같은 색이라, 판에서 2단계 떨어진 `fill-hover`를 쓴다.
 */
export const BAR_BUTTON =
	"state-layer min-h-7 min-w-7 rounded-control bg-transparent text-ink-soft hover:text-ink aria-expanded:text-ink aria-pressed:bg-fill-hover aria-pressed:text-ink data-[tone=danger]:text-danger data-[tone=danger]:hover:text-danger [&_svg:not([class*='size-'])]:size-4";

export interface FloatingBarButtonProps extends Omit<EditorButtonProps, "look" | "onGrab" | "aria-pressed"> {
	/** 켜고 끄는 서식이면 지금 켜졌는지. 켜고 끄는 버튼이 아니면 주지 않는다. */
	pressed?: boolean;
	/** 지우는 일이면 `danger`. */
	tone?: "danger";
	/** 아이콘 옆에 이름을 글자로 보인다. */
	named?: boolean;
	/** 메뉴나 팝오버를 여는 버튼으로 감싼다: `trigger={(button) => <Popover trigger={button}>…</Popover>}`. */
	trigger?: (button: ReactElement) => ReactElement;
	/** 아이콘(`<Icon icon={Bold} />`). */
	children: ReactNode;
}

/** 떠 있는 막대의 버튼(28px). 누를 때 본문에서 고른 글자와 초점을 그대로 둔다. 이름은 말풍선으로 보인다. */
export function FloatingBarButton({
	pressed,
	tone,
	named = false,
	trigger,
	label,
	children,
	...props
}: FloatingBarButtonProps) {
	const button = (
		<EditorButton
			data-slot="floating-bar-button"
			data-tone={tone}
			aria-pressed={pressed}
			label={label}
			named={named}
			look={named ? `${BAR_BUTTON} px-label-2.5 font-semibold text-type-label` : BAR_BUTTON}
			{...props}
		>
			{children}
			{named ? <span>{label}</span> : null}
		</EditorButton>
	);
	return trigger ? trigger(button) : button;
}

/** 막대 안 버튼 묶음 사이의 세로 선. */
export function FloatingBarSeparator() {
	return (
		<span
			data-slot="floating-bar-separator"
			aria-hidden="true"
			className="mx-1 h-4 w-px flex-none bg-line dark:bg-line-soft"
		/>
	);
}
