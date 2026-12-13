import { ChevronDown } from "lucide-react";
import type { MouseEventHandler, ReactNode } from "react";
import { Button, type ControlSize } from "../components/ui/button.tsx";
import { ButtonGroup, ButtonGroupSeparator } from "../components/ui/button-group.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "../components/ui/dropdown-menu.tsx";
import { Icon } from "./icon.tsx";

export interface SplitButtonProps {
	/** 왼쪽 기본 실행의 이름. 누르면 바로 실행된다. */
	children: ReactNode;
	onClick?: MouseEventHandler<HTMLButtonElement>;
	/** 오른쪽 쐐기가 여는 메뉴의 항목(MenuItem). */
	menu: ReactNode;
	/** 오른쪽 쐐기 버튼의 이름(예: "더 많은 만들기 방법"). */
	menuLabel: string;
	/** 버튼 높이 단계. 기본은 lg(40px)다. */
	size?: Exclude<ControlSize, "xs">;
	disabled?: boolean;
}

/**
 * 기본 실행과 다른 방법 메뉴를 한 덩어리로 묶은 주요 버튼(`발행하기 | ∨`).
 * 브랜드 시안(editor-brand.html)대로 주홍 그림자는 묶음 전체에 한 번만 드리우고 꺼지면 사라진다.
 */
export function SplitButton({ children, onClick, menu, menuLabel, size = "lg", disabled }: SplitButtonProps) {
	const radius = size === "sm" ? "rounded-md" : size === "md" ? "rounded-lg" : "rounded-xl";
	return (
		<ButtonGroup className={disabled ? radius : `${radius} shadow-cta [&_[data-slot=button]]:shadow-none`}>
			<Button variant="primary" size={size} onClick={onClick} disabled={disabled}>
				{children}
			</Button>
			<ButtonGroupSeparator />
			<DropdownMenu>
				<DropdownMenuTrigger
					disabled={disabled}
					render={<Button variant="primary" size={size} iconOnly aria-label={menuLabel} />}
				>
					<Icon icon={ChevronDown} />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">{menu}</DropdownMenuContent>
			</DropdownMenu>
		</ButtonGroup>
	);
}
