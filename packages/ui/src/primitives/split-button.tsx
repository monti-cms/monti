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
	/** 버튼 높이 단계. 기본은 md(32px)다. */
	size?: Exclude<ControlSize, "2xs" | "xs">;
	disabled?: boolean;
	/** 왼쪽 기본 실행만 비활성화하고 오른쪽 메뉴 단추는 열어 둔다(예: 이미 발행돼 반영할 변경이 없는 글). */
	primaryDisabled?: boolean;
}

/**
 * 기본 실행과 다른 방법 메뉴를 한 덩어리로 묶은 브랜드 버튼(`발행하기 | ∨`).
 */
export function SplitButton({
	children,
	onClick,
	menu,
	menuLabel,
	size = "md",
	disabled,
	primaryDisabled,
}: SplitButtonProps) {
	const variant = primaryDisabled ? "secondary" : "brand";
	return (
		<ButtonGroup className="rounded-control">
			<Button variant={variant} size={size} onClick={onClick} disabled={disabled || primaryDisabled}>
				{children}
			</Button>
			<ButtonGroupSeparator className={primaryDisabled ? "bg-line" : undefined} />
			<DropdownMenu>
				<DropdownMenuTrigger
					disabled={disabled}
					render={<Button variant={variant} size={size} iconOnly aria-label={menuLabel} />}
				>
					<Icon icon={ChevronDown} />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">{menu}</DropdownMenuContent>
			</DropdownMenu>
		</ButtonGroup>
	);
}
