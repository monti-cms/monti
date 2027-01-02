import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Check, ChevronRight } from "lucide-react";
import {
	type ComponentProps,
	createContext,
	type ReactElement,
	type ReactNode,
	type RefObject,
	useContext,
	useRef,
} from "react";
import { menuLabel } from "../../lib/menu-label.tsx";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { MENU_SCROLL, MENU_WIDTH, POPUP_POSITIONER } from "../../lib/popup.ts";

// shadcn/ui(base-nova) dropdown-menu(DropdownMenu · Trigger · Content · Item · Separator · Shortcut · Sub)와 그 위의 Monti Menu.

/** 메뉴가 다 닫힌 뒤에 할 일과, 그 일을 맡긴 누름. */
interface AfterClose {
	run: () => void;
	event: Event;
}

/** 메뉴 하나에 많아야 하나다. */
const AfterCloseContext = createContext<RefObject<AfterClose | null> | null>(null);

export function DropdownMenu({ onOpenChange, onOpenChangeComplete, ...props }: MenuPrimitive.Root.Props) {
	const host = useOverlayHost();
	const afterClose = useRef<AfterClose | null>(null);
	const handleOpenChange: MenuPrimitive.Root.Props["onOpenChange"] = (open, details) => {
		onOpenChange?.(open, details);
		// 눌러도 닫히지 않는 항목이 맡긴 일이, 나중에 Escape나 다른 항목으로 닫을 때 실행되지 않게 한다.
		const isClosedByItem = !open && !details.isCanceled && details.event === afterClose.current?.event;
		if (!isClosedByItem) afterClose.current = null;
	};
	const handleOpenChangeComplete = (open: boolean) => {
		onOpenChangeComplete?.(open);
		if (open) return;
		const pending = afterClose.current;
		afterClose.current = null;
		// 판이 사라진 다음에야 초점이 여는 버튼으로 돌아간다. 그 뒤에 부른다.
		if (pending) setTimeout(pending.run);
	};
	return (
		<AfterCloseContext value={afterClose}>
			<MenuPrimitive.Root
				data-slot="dropdown-menu"
				{...props}
				onOpenChange={handleOpenChange}
				onOpenChangeComplete={handleOpenChangeComplete}
				{...(host.open ? { open: true, modal: false } : null)}
			/>
		</AfterCloseContext>
	);
}

export function DropdownMenuTrigger(props: MenuPrimitive.Trigger.Props) {
	return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

/** 메뉴의 떠 있는 판(popover). 안쪽 칸 색이 popover 바탕을 따르고, 모서리는 안쪽 줄 + 여백 1.5다. */
export function DropdownMenuContent({
	side,
	align = "start",
	sideOffset = 6,
	alignOffset,
	children,
}: Pick<MenuPrimitive.Positioner.Props, "side" | "align" | "sideOffset" | "alignOffset"> & { children: ReactNode }) {
	const host = useOverlayHost();
	return (
		<MenuPrimitive.Portal container={host.container}>
			<MenuPrimitive.Positioner
				{...POPUP_POSITIONER}
				className="isolate outline-none"
				side={side}
				align={align}
				sideOffset={sideOffset}
				alignOffset={alignOffset}
			>
				<MenuPrimitive.Popup
					data-slot="dropdown-menu-content"
					data-monti-surface="popover"
					className={`${MENU_SCROLL} ${MENU_WIDTH} data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 origin-(--transform-origin) rounded-around-1.5 bg-popover p-1.5 font-sans text-ink text-type-menu shadow-float outline-none ease-out data-closed:overflow-hidden motion-safe:duration-100 motion-safe:data-closed:animate-out motion-safe:data-open:animate-in`}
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
	/**
	 * 이 항목을 눌러 메뉴가 다 닫히고 초점이 여는 버튼으로 돌아온 뒤에 부른다. 여는 버튼을 숨기거나 없애는 일은 `onClick` 대신 여기에
	 * 둔다. 닫히는 동안 버튼이 사라지면 판이 자리를 잃고 화면 모서리로 튄다.
	 */
	onAfterClose?: () => void;
}

/** 메뉴 한 줄의 모양. 하위 메뉴를 여는 줄과 하나만 고르는 줄(언어 메뉴)도 같은 모양이다. */
const MENU_ITEM =
	"group/dropdown-menu-item relative flex h-8.5 cursor-pointer select-none items-center gap-2 rounded-control px-2.5 outline-hidden data-disabled:pointer-events-none state-layer data-[variant=destructive]:text-danger data-disabled:opacity-40 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-soft data-[variant=destructive]:[&_svg]:text-danger";

export function MenuItem({ danger, trail, onAfterClose, onClick, children, ...props }: MenuItemProps) {
	const afterClose = useContext(AfterCloseContext);
	const handleClick: MenuItemProps["onClick"] = (event) => {
		onClick?.(event);
		if (onAfterClose && afterClose) afterClose.current = { run: onAfterClose, event: event.nativeEvent };
	};
	return (
		<MenuPrimitive.Item
			data-slot="dropdown-menu-item"
			data-variant={danger ? "destructive" : "default"}
			className={MENU_ITEM}
			{...props}
			onClick={handleClick}
		>
			{menuLabel(children)}
			{trail ? (
				<span
					data-slot="dropdown-menu-shortcut"
					className="ml-auto inline-flex shrink-0 text-ink-soft text-type-caption"
				>
					{trail}
				</span>
			) : null}
		</MenuPrimitive.Item>
	);
}

export type MenuRadioGroupProps = Omit<MenuPrimitive.RadioGroup.Props, "className" | "style">;

/** 메뉴 안에서 하나를 고르는 항목 묶음. */
export function MenuRadioGroup(props: MenuRadioGroupProps) {
	return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

export interface MenuRadioItemProps extends Omit<MenuPrimitive.RadioItem.Props, "className" | "style"> {
	/** 끝에 흐리게 붙는 갈래 이름 등의 문구. */
	trail?: ReactNode;
}

const MENU_INDICATOR = "flex w-4 shrink-0 items-center justify-end data-unchecked:invisible";

/** 현재 선택을 보조기기에도 알리고, 체크 자리를 모든 항목의 오른쪽 끝에 둔다. */
export function MenuRadioItem({ closeOnClick = true, trail, children, ...props }: MenuRadioItemProps) {
	return (
		<MenuPrimitive.RadioItem
			data-slot="dropdown-menu-radio-item"
			className={MENU_ITEM}
			closeOnClick={closeOnClick}
			{...props}
		>
			{menuLabel(children)}
			<span className="ms-auto flex shrink-0 items-center gap-2">
				{trail ? (
					<span data-slot="dropdown-menu-shortcut" className="shrink-0 text-ink-soft text-type-caption">
						{trail}
					</span>
				) : null}
				<MenuPrimitive.RadioItemIndicator keepMounted className={MENU_INDICATOR}>
					<Check className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
				</MenuPrimitive.RadioItemIndicator>
			</span>
		</MenuPrimitive.RadioItem>
	);
}

export type MenuCheckboxItemProps = Omit<MenuPrimitive.CheckboxItem.Props, "className" | "style">;

/** 한 항목을 켜거나 끄는 메뉴. 체크 상태와 표시는 같은 값에서 나온다. */
export function MenuCheckboxItem({ closeOnClick = true, children, ...props }: MenuCheckboxItemProps) {
	return (
		<MenuPrimitive.CheckboxItem
			data-slot="dropdown-menu-checkbox-item"
			className={MENU_ITEM}
			closeOnClick={closeOnClick}
			{...props}
		>
			{menuLabel(children)}
			<MenuPrimitive.CheckboxItemIndicator keepMounted className={`ms-auto ${MENU_INDICATOR}`}>
				<Check className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
			</MenuPrimitive.CheckboxItemIndicator>
		</MenuPrimitive.CheckboxItem>
	);
}

export function MenuSeparator() {
	return <MenuPrimitive.Separator data-slot="dropdown-menu-separator" className="mx-1 my-1 h-px bg-line-soft" />;
}

export interface SubmenuProps {
	/** 하위 메뉴를 여는 줄의 이름. 끝에 `›`가 붙는다. */
	label: ReactNode;
	/** 하위 메뉴의 항목(MenuItem). */
	children: ReactNode;
}

/** 옆으로 열리는 하위 메뉴. 줄에 올리거나 →로 열고, 화면 끝에 닿으면 반대쪽으로 열린다. */
export function Submenu({ label, children }: SubmenuProps) {
	return (
		<MenuPrimitive.SubmenuRoot>
			<MenuPrimitive.SubmenuTrigger data-slot="dropdown-menu-sub-trigger" className={MENU_ITEM}>
				{menuLabel(label)}
				<ChevronRight className="ml-auto" strokeWidth={1.75} aria-hidden="true" />
			</MenuPrimitive.SubmenuTrigger>
			{/* 판의 여백(p-1.5)만큼 끌어올려 하위 메뉴의 첫 줄이 여는 줄과 나란히 선다. */}
			<DropdownMenuContent sideOffset={4} alignOffset={-6}>
				{children}
			</DropdownMenuContent>
		</MenuPrimitive.SubmenuRoot>
	);
}

export interface MenuProps {
	/** 메뉴를 여는 버튼. Button 같은 요소 하나를 준다. */
	trigger: ReactElement;
	children: ReactNode;
	align?: "start" | "center" | "end";
	/** 메뉴가 열리거나 닫힐 때. 여는 버튼이 가리킬 때만 보이는 것이면 열린 동안 붙잡아 둔다. */
	onOpenChange?: (open: boolean) => void;
}

/** 눌러서 여는 메뉴. 떠 있는 판(popover)이다. */
export function Menu({ trigger, children, align = "start", onOpenChange }: MenuProps) {
	return (
		<DropdownMenu onOpenChange={(open) => onOpenChange?.(open)}>
			<DropdownMenuTrigger render={trigger} />
			<DropdownMenuContent align={align}>{children}</DropdownMenuContent>
		</DropdownMenu>
	);
}
