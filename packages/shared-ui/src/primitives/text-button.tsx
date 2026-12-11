import { Button as BaseButton } from "@base-ui/react/button";
import type { ReactNode } from "react";
import { BUSY_GUARD } from "./busy.ts";
import { ButtonLabel } from "./button-label.tsx";
import { withoutEscapes } from "./closed.ts";
import { useUiLabels } from "./labels.tsx";
import { linkProps } from "./link.tsx";
import { Spinner } from "./spinner.tsx";

type Closed = "className" | "style" | "render" | "nativeButton" | "children";

export interface TextButtonProps extends Omit<BaseButton.Props, Closed> {
	/** `plain`(기본, 흐린 잉크, 가리키면 밑줄), `underline`(늘 밑줄: 어딘가로 가거나 연다), `quiet`(덜 중요), `danger`. */
	variant?: "plain" | "underline" | "quiet" | "danger";
	/** 글자 크기: `note` 13px(기본), `caption` 12px(필드 라벨 줄, 값을 고르는 메뉴를 여는 버튼). */
	size?: "note" | "caption";
	/** `ai`: 어시스턴트에게 시키는 버튼의 파란 글자(파랑은 AI만 쓴다). */
	tone?: "ai";
	/** 적힌 그대로의 값(주소, 식별자): 고정폭 글자. */
	mono?: boolean;
	/** 글자 앞 아이콘(note 14px · 간격 6, caption 12px · 간격 4). */
	icon?: ReactNode;
	/** 하고 있는 일: 글자 앞에 글자 높이의 고리가 서고, 흐리지 않으며 포커스를 지킨 채 다시 눌리지 않는다. 일할 수 있는 버튼은 쉴 때 `false`를 줘서 고리의 자리를 지킨다(아이콘이 있으면 고리는 아이콘 자리에 선다). */
	loading?: boolean;
	/** 주소로 가는 글자 버튼: 링크다. */
	href?: string;
	children?: ReactNode;
}

/**
 * 글자 버튼: 버튼 높이를 둘 수 없는 자리(문장 안, 필드 라벨 줄, 낮은 줄)의 동작. 바탕을 깔지 않고, 가리키면 잉크가 되고 밑줄이 생기거나 진해진다.
 * 보이는 높이는 글자의 줄이고 누르는 자리는 위아래로 넓혀 24px 이상이다. 키보드 고리는 글자 둘레(2px 떨어진 2px 선)에 선다.
 */
export function TextButton({
	variant = "plain",
	size = "note",
	tone,
	mono,
	icon,
	loading,
	disabled,
	href,
	children,
	...props
}: TextButtonProps) {
	const labels = useUiLabels();
	const busy = loading === true;
	const held = busy && !disabled;
	return (
		<BaseButton
			className={`mt-hit mt-text-btn mt-text-${size}`}
			data-variant={variant}
			data-tone={tone}
			data-mono={mono || undefined}
			data-loading={busy || undefined}
			aria-busy={busy || undefined}
			disabled={disabled || busy}
			focusableWhenDisabled={held}
			{...linkProps(href)}
			{...withoutEscapes(props)}
			{...(held ? BUSY_GUARD : {})}
		>
			{icon !== undefined && <span className="mt-icon">{busy ? <Spinner size="text" /> : icon}</span>}
			<ButtonLabel loading={busy} spinner={icon === undefined && loading !== undefined ? "text" : undefined}>
				{children ?? labels.loading}
			</ButtonLabel>
		</BaseButton>
	);
}
