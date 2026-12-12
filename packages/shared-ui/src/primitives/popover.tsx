import { Popover as BasePopover } from "@base-ui/react/popover";
import type { ReactElement, ReactNode } from "react";

export interface PopoverProps {
	/** 팝오버를 여는 버튼. Button 같은 요소 하나를 준다. */
	trigger: ReactElement;
	/** 팝오버 제목. 팝오버의 이름이 된다. */
	title?: ReactNode;
	children: ReactNode;
	align?: "start" | "center" | "end";
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
}

/** 입력칸 한두 개로 끝나는 짧은 인라인 편집(링크 넣기 등). 떠 있는 면이라 깊이 단계 2다. Escape나 바깥 클릭으로 닫힌다. */
export function Popover({ trigger, title, children, align = "start", onOpenChange, ...rest }: PopoverProps) {
	return (
		<BasePopover.Root {...rest} onOpenChange={(open) => onOpenChange?.(open)}>
			<BasePopover.Trigger render={trigger} />
			<BasePopover.Portal>
				<BasePopover.Positioner className="monti-positioner" sideOffset={6} align={align}>
					<BasePopover.Popup className="monti-popover" data-monti-level="2">
						{title ? <BasePopover.Title className="monti-popover-title">{title}</BasePopover.Title> : null}
						{children}
					</BasePopover.Popup>
				</BasePopover.Positioner>
			</BasePopover.Portal>
		</BasePopover.Root>
	);
}
