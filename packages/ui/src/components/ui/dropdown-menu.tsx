import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type { ComponentProps, ReactElement, ReactNode } from "react";

// shadcn/ui(base-nova) dropdown-menu(DropdownMenu · Trigger · Content · Item · Separator · Shortcut)와 그 위의 Monti Menu.

export function DropdownMenu(props: MenuPrimitive.Root.Props) {
	return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

export function DropdownMenuTrigger(props: MenuPrimitive.Trigger.Props) {
	return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

/** 메뉴의 떠 있는 판(popover). 안쪽 칸 색이 popover 바탕을 따르고, 모서리는 안쪽 줄 + 여백 1.5다. */
export function DropdownMenuContent({
	align = "start",
	sideOffset = 6,
	children,
}: Pick<MenuPrimitive.Positioner.Props, "align" | "sideOffset"> & { children: ReactNode }) {
	return (
		<MenuPrimitive.Portal>
			<MenuPrimitive.Positioner className="isolate z-50 outline-none" align={align} sideOffset={sideOffset}>
				<MenuPrimitive.Popup
					data-slot="dropdown-menu-content"
					data-monti-surface="popover"
					className="data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 z-50 max-h-(--available-height) min-w-48 origin-(--transform-origin) overflow-y-auto overflow-x-hidden rounded-around-1.5 bg-popover p-1.5 font-sans text-ink text-type-menu shadow-float outline-none duration-100 ease-out data-closed:animate-out data-open:animate-in data-closed:overflow-hidden motion-reduce:animate-none"
				>
					{children}
				</MenuPrimitive.Popup>
			</MenuPrimitive.Positioner>
		</MenuPrimitive.Portal>
	);
}

export interface MenuItemProps extends Omit<ComponentProps<typeof MenuPrimitive.Item>, "className" | "style"> {
	/** 지우기처럼 되돌리기 어려운 항목. */
	danger?: boolean;
	/** 끝에 흐리게 붙는 문구(단축키 등). */
	trail?: ReactNode;
}

export function MenuItem({ danger, trail, children, ...props }: MenuItemProps) {
	return (
		<MenuPrimitive.Item
			data-slot="dropdown-menu-item"
			data-variant={danger ? "destructive" : "default"}
			className="group/dropdown-menu-item relative flex h-8.5 cursor-pointer select-none items-center gap-2 rounded-control px-2.5 outline-hidden data-disabled:pointer-events-none data-highlighted:bg-fill data-[variant=destructive]:text-danger data-disabled:opacity-40 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-soft data-[variant=destructive]:[&_svg]:text-danger"
			{...props}
		>
			{children}
			{trail ? (
				<span data-slot="dropdown-menu-shortcut" className="ml-auto inline-flex text-ink-soft text-type-caption">
					{trail}
				</span>
			) : null}
		</MenuPrimitive.Item>
	);
}

export function MenuSeparator() {
	return <MenuPrimitive.Separator data-slot="dropdown-menu-separator" className="mx-1 my-1 h-px bg-line-soft" />;
}

export interface MenuProps {
	/** 메뉴를 여는 버튼. Button 같은 요소 하나를 준다. */
	trigger: ReactElement;
	children: ReactNode;
	align?: "start" | "center" | "end";
}

/** 눌러서 여는 메뉴. 떠 있는 판(popover)이다. */
export function Menu({ trigger, children, align = "start" }: MenuProps) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger render={trigger} />
			<DropdownMenuContent align={align}>{children}</DropdownMenuContent>
		</DropdownMenu>
	);
}
