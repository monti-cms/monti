import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { type ComponentProps, type PointerEvent, type ReactNode, useRef } from "react";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { cn, focusRing } from "../lib/utils.ts";

// 편집기 부품(서식 막대 · 블록 손잡이 · 표 손잡이)이 함께 쓰는 버튼. 모양은 부품이 정하고, 이 파일은 index.ts로 내보내지 않는다.

/** 편집기 부품이 함께 쓰는 전환. `--state-layer`가 있어야 올림과 누름이 서서히 바뀐다. */
export const EDITOR_TRANSITION =
	"transition-[--state-layer,color,background-color,border-color,box-shadow,opacity] duration-150 ease-out motion-reduce:transition-none";

export interface EditorButtonProps
	extends Omit<ComponentProps<typeof ButtonPrimitive>, "children" | "className" | "style" | "render" | "aria-label"> {
	/** 버튼 이름. 접근성 이름이자 말풍선이다. */
	label: string;
	/** 이름이 버튼에 글자로 이미 쓰여 있으면 말풍선과 접근성 이름을 따로 달지 않는다. */
	named?: boolean;
	/** 부품이 정하는 모양. */
	look: string;
	/**
	 * 끌기를 받는 손잡이. 메뉴는 원래 누르는 순간 열려 끌 때마다 함께 열리므로, 이 값이 있으면 누름을 메뉴에 넘기지 않고
	 * 떼었을 때(click) 열리게 한다. 끌다가 손잡이 위로 돌아와 놓으면 끌기를 그만둔 것이라 열지 않는다.
	 */
	onGrab?: (event: PointerEvent<HTMLButtonElement>) => void;
	children: ReactNode;
}

/**
 * 누를 때 본문의 초점과 고른 글자를 빼앗지 않는 버튼. 받은 속성(`ref` · `onClick` · `aria-expanded`)을 모두 안쪽 버튼에 넘겨서,
 * `Menu` · `Popover`의 `trigger`로 줘도 말풍선과 메뉴가 같은 버튼에 함께 붙는다.
 */
export function EditorButton({
	label,
	named = false,
	look,
	onGrab,
	onPointerDown,
	onPointerLeave,
	onMouseDown,
	onClick,
	children,
	...props
}: EditorButtonProps) {
	const dragged = useRef(false);
	const button = (
		<ButtonPrimitive
			type="button"
			aria-label={named ? undefined : label}
			{...props}
			onPointerDown={(event) => {
				dragged.current = false;
				(onGrab ?? onPointerDown)?.(event);
			}}
			onPointerLeave={(event) => {
				if (event.buttons === 1) dragged.current = true;
				onPointerLeave?.(event);
			}}
			onClick={(event) => {
				// 키보드로 누르면 detail이 0이다.
				if (onGrab && event.detail > 0 && dragged.current) return;
				onClick?.(event);
			}}
			onMouseDown={(event) => {
				event.preventDefault();
				if (!onGrab) onMouseDown?.(event);
			}}
			className={cn(
				"relative inline-flex flex-none cursor-pointer select-none items-center justify-center border-0 font-sans outline-none disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0",
				EDITOR_TRANSITION,
				focusRing,
				look,
			)}
		>
			{children}
		</ButtonPrimitive>
	);
	return named ? button : <Tooltip label={label}>{button}</Tooltip>;
}
