import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { ComponentProps, ReactNode } from "react";

export interface MenuProps {
	/** 메뉴를 여는 버튼. */
	trigger: ReactNode;
	children: ReactNode;
	align?: "start" | "center" | "end";
}

/** 눌러서 여는 메뉴. 떠 있는 면이라 깊이 단계 2다. */
export function Menu({ trigger, children, align = "start" }: MenuProps) {
	return (
		<BaseMenu.Root>
			<BaseMenu.Trigger render={<span style={{ display: "inline-flex" }}>{trigger}</span>} />
			<MenuPopup align={align}>{children}</MenuPopup>
		</BaseMenu.Root>
	);
}

/** 메뉴의 떠 있는 면. SplitButton처럼 트리거를 따로 두는 부품도 같은 면을 쓴다. */
export function MenuPopup({ children, align }: { children: ReactNode; align: MenuProps["align"] }) {
	return (
		<BaseMenu.Portal>
			<BaseMenu.Positioner className="monti-positioner" sideOffset={6} align={align}>
				<BaseMenu.Popup className="monti-menu" data-monti-level="2">
					{children}
				</BaseMenu.Popup>
			</BaseMenu.Positioner>
		</BaseMenu.Portal>
	);
}

export interface MenuItemProps extends Omit<ComponentProps<typeof BaseMenu.Item>, "className" | "style"> {
	/** 지우기처럼 되돌리기 어려운 항목. */
	danger?: boolean;
	/** 끝에 흐리게 붙는 문구(단축키 등). */
	trail?: ReactNode;
}

export function MenuItem({ danger, trail, children, ...rest }: MenuItemProps) {
	return (
		<BaseMenu.Item {...rest} className="monti-menu-item" data-danger={danger || undefined}>
			{children}
			{trail ? <span className="monti-menu-trail">{trail}</span> : null}
		</BaseMenu.Item>
	);
}

export function MenuSeparator() {
	return <BaseMenu.Separator className="monti-menu-separator" />;
}
