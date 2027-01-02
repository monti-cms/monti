import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { menuLabel } from "../../lib/menu-label.tsx";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { MENU_SCROLL, MENU_WIDTH, POPUP_POSITIONER } from "../../lib/popup.ts";

// Base UI ContextMenu(Root · Trigger · Portal · Positioner · Popup · Item · Separator)를 Monti popover 토큰으로 감싼다.
// `trigger`를 `render`로 직접 붙여 `<tr>` 같은 표 행에도 불필요한 래퍼 없이 우클릭 메뉴를 달 수 있다.

export interface ContextMenuItemProps
	extends Omit<ComponentProps<typeof ContextMenuPrimitive.Item>, "className" | "style"> {
	/** 지우기처럼 되돌리기 어려운 항목. */
	danger?: boolean;
	/** 끝에 흐리게 붙는 문구(단축키 등). */
	trail?: ReactNode;
}

export function ContextMenuItem({ danger, trail, children, ...props }: ContextMenuItemProps) {
	return (
		<ContextMenuPrimitive.Item
			data-slot="context-menu-item"
			data-variant={danger ? "destructive" : "default"}
			className="group/context-menu-item state-layer relative flex h-8.5 cursor-pointer select-none items-center gap-2 rounded-control px-2.5 outline-hidden data-disabled:pointer-events-none data-[variant=destructive]:text-danger data-disabled:opacity-40 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-soft data-[variant=destructive]:[&_svg]:text-danger"
			{...props}
		>
			{menuLabel(children)}
			{trail ? (
				<span
					data-slot="context-menu-shortcut"
					className="ml-auto inline-flex shrink-0 text-ink-soft text-type-caption"
				>
					{trail}
				</span>
			) : null}
		</ContextMenuPrimitive.Item>
	);
}

export function ContextMenuSeparator() {
	return <ContextMenuPrimitive.Separator data-slot="context-menu-separator" className="mx-1 my-1 h-px bg-line-soft" />;
}

export interface ContextMenuProps {
	/** 우클릭 대상 요소. `<tr>`이나 `<div>` 등 단일 요소를 주면 래퍼 없이 그대로 트리거로 쓴다. */
	trigger: ReactElement;
	/** 메뉴 안의 항목(`ContextMenuItem` · `ContextMenuSeparator`). */
	children: ReactNode;
	/** 메뉴 열기를 잠시 끌 때. */
	disabled?: boolean;
	/** 메뉴를 열고 닫은 순간을 호출자에게 알린다. */
	onOpenChange?: (open: boolean) => void;
}

/** 우클릭으로 여는 컨텍스트 메뉴. 떠 있는 판(popover)이다. */
export function ContextMenu({ trigger, children, disabled, onOpenChange }: ContextMenuProps) {
	const host = useOverlayHost();
	return (
		<ContextMenuPrimitive.Root
			data-slot="context-menu"
			disabled={disabled}
			onOpenChange={(open) => onOpenChange?.(open)}
		>
			<ContextMenuPrimitive.Trigger data-slot="context-menu-trigger" render={trigger} />
			<ContextMenuPrimitive.Portal container={host.container}>
				<ContextMenuPrimitive.Positioner {...POPUP_POSITIONER} className="isolate outline-none">
					<ContextMenuPrimitive.Popup
						data-slot="context-menu-content"
						data-monti-surface="popover"
						className={`${MENU_SCROLL} ${MENU_WIDTH} data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 origin-(--transform-origin) rounded-around-1.5 bg-popover p-1.5 font-sans text-ink text-type-menu shadow-float outline-none ease-out data-closed:overflow-hidden motion-safe:duration-100 motion-safe:data-closed:animate-out motion-safe:data-open:animate-in`}
					>
						{children}
					</ContextMenuPrimitive.Popup>
				</ContextMenuPrimitive.Positioner>
			</ContextMenuPrimitive.Portal>
		</ContextMenuPrimitive.Root>
	);
}
