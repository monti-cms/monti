import { Button as BaseButton } from "@base-ui/react/button";
import { createContext, type ReactNode, useContext } from "react";
import { withoutEscapes } from "./closed.ts";
import type { ShortcutKeys } from "./shortcut.tsx";
import { Tooltip } from "./tooltip.tsx";

export type IconButtonSize = "md" | "sm" | "xs";
export type IconButtonTone = "danger" | "quiet" | "ai";

/**
 * 자기가 그리지 않는 아이콘 버튼의 크기와 톤을 정해 주는 자리(입력 칸의 끝 컨트롤은 칸보다 한 단계 작다).
 * 버튼에 직접 준 prop이 이긴다. 부모가 자손 선택자로 버튼을 덮어쓰지 않는다.
 */
export const IconButtonContext = createContext<{ size?: IconButtonSize; tone?: IconButtonTone }>({});

type Closed = "className" | "style" | "render" | "nativeButton" | "children" | "aria-label" | "aria-pressed";

export interface IconButtonProps extends Omit<BaseButton.Props, Closed> {
	/** 접근성 이름이자 가리킬 때의 툴팁. 늘 준다. */
	label: string;
	/** 아이콘 하나(Carbon). */
	children: ReactNode;
	/** `ghost`(기본) 또는 보내는 버튼의 `primary`(검은 바탕). */
	variant?: "ghost" | "primary";
	/** `md` 32 · `sm` 28 · `xs` 24(아이콘 14px, 4px 모서리). */
	size?: IconButtonSize;
	/** 켜진 토글: 켜진 동안 선택 바탕을 지킨다. */
	pressed?: boolean;
	/** `danger` 지우기와 빼기, `quiet` 가리키기 전까지 흐림, `ai` 어시스턴트의 ✦(파랑). */
	tone?: IconButtonTone;
	/** 툴팁의 단축키. */
	shortcut?: ShortcutKeys;
	/** 툴팁이 서는 쪽. */
	side?: "top" | "bottom" | "left" | "right";
}

/** 둥근 아이콘 버튼. 바탕 위에서는 알약(원), 떠 있는 네모 면 안에서는 6px, `xs`는 어디서나 4px다. */
export function IconButton({
	label,
	children,
	variant = "ghost",
	size: ownSize,
	pressed,
	tone: ownTone,
	shortcut,
	side,
	...props
}: IconButtonProps) {
	const outer = useContext(IconButtonContext);
	const size = ownSize ?? outer.size ?? "md";
	const tone = ownTone ?? outer.tone;
	return (
		<Tooltip label={label} shortcut={shortcut} side={side}>
			<BaseButton
				className="mt-icon-btn"
				type="button"
				aria-label={label}
				aria-pressed={pressed}
				data-variant={variant}
				data-size={size}
				data-tone={tone}
				{...withoutEscapes(props)}
			>
				<span className="mt-icon">{children}</span>
			</BaseButton>
		</Tooltip>
	);
}
