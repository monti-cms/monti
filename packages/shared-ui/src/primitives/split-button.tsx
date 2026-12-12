import { Menu as BaseMenu } from "@base-ui/react/menu";
import { ChevronDown } from "lucide-react";
import type { MouseEventHandler, ReactNode } from "react";
import { Button } from "./button.tsx";
import { Icon } from "./icon.tsx";
import { MenuPopup } from "./menu.tsx";

export interface SplitButtonProps {
	/** 왼쪽 기본 실행의 이름. 누르면 바로 실행된다. */
	children: ReactNode;
	onClick?: MouseEventHandler<HTMLButtonElement>;
	/** 오른쪽 쐐기가 여는 메뉴의 항목(MenuItem). */
	menu: ReactNode;
	/** 오른쪽 쐐기 버튼의 이름(예: "더 많은 만들기 방법"). */
	menuLabel: string;
	disabled?: boolean;
}

/** 기본 실행과 다른 방법 메뉴를 한 덩어리로 묶은 주요 버튼(`+ 새 글 | ∨`). 높이는 lg(36px)다. */
export function SplitButton({ children, onClick, menu, menuLabel, disabled }: SplitButtonProps) {
	return (
		<span className="monti-split">
			<Button variant="primary" size="lg" onClick={onClick} disabled={disabled}>
				{children}
			</Button>
			<BaseMenu.Root>
				<BaseMenu.Trigger
					disabled={disabled}
					render={<Button variant="primary" size="lg" iconOnly aria-label={menuLabel} />}
				>
					<Icon icon={ChevronDown} />
				</BaseMenu.Trigger>
				<MenuPopup align="end">{menu}</MenuPopup>
			</BaseMenu.Root>
		</span>
	);
}
