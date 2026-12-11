import { Button as BaseButton } from "@base-ui/react/button";
import type { ReactNode } from "react";
import { BUSY_GUARD } from "./busy.ts";
import { ButtonLabel } from "./button-label.tsx";
import { withoutEscapes } from "./closed.ts";
import { linkProps } from "./link.tsx";
import { Spinner } from "./spinner.tsx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "ghost-danger" | "danger" | "outline-danger";
export type ControlSize = "lg" | "md" | "sm" | "xs";

/** 부품이 열어 두지 않는 것: 모양은 의미 prop으로만 정한다. */
type Closed = "className" | "style" | "render" | "nativeButton" | "children";

export interface ButtonProps extends Omit<BaseButton.Props, Closed> {
	/** 무게: 화면(떠 있는 면)마다 하나인 `primary`, 곁 동작 `secondary`, 홀로 선 가벼운 동작 `ghost`, 지우는 ghost `ghost-danger`, 확인 대화상자의 `danger`, 홀로 선 지우기 `outline-danger`. */
	variant?: ButtonVariant;
	/** 높이: `lg` 36 · `md` 32(기본) · `sm` 28 · `xs` 24. 같은 이름의 입력 칸과 높이가 같다. */
	size?: ControlSize;
	/** 말 앞의 아이콘(Carbon). 일하는 동안 그 자리에 고리가 선다. */
	icon?: ReactNode;
	/** 하고 있는 일. 고리가 앞에 서고, 채움은 그대로이며, 포커스를 지킨 채(`aria-disabled`) 다시 눌리지 않는다. 일할 수 있는 버튼은 쉴 때 `false`를 준다: 일하는 줄의 폭을 미리 지켜 일을 시작해도 옆이 움직이지 않는다. */
	loading?: boolean;
	/** 이 버튼이 바꿔 달 다른 말들("발행됨"): 가장 넓은 말의 폭을 차지한다. */
	reserve?: readonly string[];
	/** `disabled`와 함께: 흐리지만 포커스가 남는다(`aria-disabled`). 스스로의 누름이 끈 버튼에 쓴다. */
	focusableWhenDisabled?: boolean;
	/** `full`은 담은 것의 폭을 채운다. */
	width?: "full";
	/** 주소로 가는 버튼: 같은 모양의 링크다. */
	href?: string;
	children: ReactNode;
}

/**
 * 알약 버튼. 테두리와 그림자가 없고(`outline-danger`만 안쪽 1px 선), 글자는 500이다. 양옆 여백은 높이의 절반에서 2px 뺀 값이고,
 * 떠 있는 네모 면(`data-shape="square"`) 안에서는 6px 모서리가 된다. 어떤 상태에서도 크기와 글자 자리가 바뀌지 않는다.
 */
export function Button({
	variant = "primary",
	size = "md",
	icon,
	loading,
	reserve,
	disabled,
	focusableWhenDisabled,
	width,
	href,
	children,
	...props
}: ButtonProps) {
	const busy = loading === true;
	const held = (busy && !disabled) || Boolean(disabled && focusableWhenDisabled);
	const spinnerSize = size === "sm" || size === "xs" ? "sm" : "md";
	return (
		<BaseButton
			className="mt-btn"
			data-variant={variant}
			data-size={size}
			data-width={width}
			data-loading={busy || undefined}
			aria-busy={busy || undefined}
			disabled={disabled || busy}
			focusableWhenDisabled={held}
			{...linkProps(href)}
			{...withoutEscapes(props)}
			{...(held ? BUSY_GUARD : {})}
		>
			{icon !== undefined && (
				<span className="mt-icon" data-slot="lead">
					{busy ? <Spinner size={spinnerSize} /> : icon}
				</span>
			)}
			<ButtonLabel
				reserve={reserve}
				loading={busy}
				spinner={icon === undefined && loading !== undefined ? spinnerSize : undefined}
			>
				{children}
			</ButtonLabel>
		</BaseButton>
	);
}
