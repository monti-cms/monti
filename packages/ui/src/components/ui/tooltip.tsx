import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../../lib/popup.ts";

// shadcn/ui(base-nova) tooltip(TooltipTrigger · TooltipContent)을 한 부품으로 묶었다.

/** 말풍선들이 여는 지연을 함께 나누는 묶음. 화면 뿌리에 하나 둔다. */
export const TooltipProvider = TooltipPrimitive.Provider;

export interface TooltipProps {
	/** 말풍선이 가리킬 요소. Button 같은 요소 하나를 준다. */
	children: ReactElement;
	label: ReactNode;
	/** 말풍선이 서는 쪽. 기본은 위(`top`), 접힌 사이드바처럼 화면 가장자리에 붙은 요소는 오른쪽(`right`). */
	side?: "top" | "right";
	/** 아이콘처럼 스스로 초점을 받지 못하는 요소를 키보드로도 가리킬 수 있게 한다. */
	focusable?: boolean;
	/** 말풍선을 열지 않는다. 넓은 자리에서 버튼이 이름을 글자로 보일 때처럼, 같은 요소를 두고 말풍선만 끈다. */
	disabled?: boolean;
	/** 눌러도 말풍선을 닫지 않는다. 누른 결과로 `label`이 바뀌는 버튼(`복사` → `복사했어요`)에 쓴다. */
	keepOnClick?: boolean;
	/** 열림을 부르는 쪽이 들고 있을 때. 스크롤로 가리키던 요소가 밀려나는 판처럼, 직접 닫아야 하는 자리에 `onOpenChange`와 함께 준다. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

/** 아이콘만 있는 버튼 같은 것에 이름을 보여 주는 짧은 말풍선. 가리키거나 키보드 초점이 닿으면 열린다. */
export function Tooltip({
	children,
	label,
	side = "top",
	focusable = false,
	disabled = false,
	keepOnClick = false,
	open,
	onOpenChange,
}: TooltipProps) {
	const host = useOverlayHost();
	return (
		<TooltipPrimitive.Root
			data-slot="tooltip"
			open={host.open ?? open}
			onOpenChange={(next) => onOpenChange?.(next)}
			disabled={disabled}
		>
			<TooltipPrimitive.Trigger
				closeOnClick={!keepOnClick}
				data-slot="tooltip-trigger"
				tabIndex={focusable ? 0 : undefined}
				render={children}
			/>
			{disabled ? null : (
				<TooltipPrimitive.Portal container={host.container}>
					<TooltipPrimitive.Positioner {...POPUP_POSITIONER} side={side} sideOffset={6} className="isolate">
						<TooltipPrimitive.Popup
							data-slot="tooltip-content"
							data-monti-inverse=""
							className="data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=delayed-open]:fade-in-0 data-closed:fade-out-0 data-open:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-closed:zoom-out-95 data-open:zoom-in-95 inline-flex h-7 w-fit max-w-xs origin-(--transform-origin) items-center rounded-control px-2.5 font-sans font-semibold text-type-label motion-safe:data-[state=delayed-open]:animate-in motion-safe:data-closed:animate-out motion-safe:data-open:animate-in"
						>
							{label}
						</TooltipPrimitive.Popup>
					</TooltipPrimitive.Positioner>
				</TooltipPrimitive.Portal>
			)}
		</TooltipPrimitive.Root>
	);
}
