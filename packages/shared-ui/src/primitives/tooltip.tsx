import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";
import { Shortcut, type ShortcutKeys } from "./shortcut.tsx";

/** 툴팁을 한 번 뜨게 한 뒤 옆 버튼으로 옮기면 기다리지 않고 뜬다. 앱의 뿌리에 하나 둔다. */
export function TooltipProvider({ children }: { children: ReactNode }) {
	return <BaseTooltip.Provider delay={400}>{children}</BaseTooltip.Provider>;
}

export interface TooltipProps {
	/** 이름: 한두 낱말. 문장은 넣지 않는다. */
	label: ReactNode;
	/** 오른쪽에 흐리게 붙는 단축키(시스템 표기로 쓴다). */
	shortcut?: ShortcutKeys;
	side?: "top" | "bottom" | "left" | "right";
	/** 툴팁이 이름을 붙이는 것(버튼 하나). 받은 props를 그 요소에 넘긴다. */
	children: ReactElement;
}

/**
 * 글자 없는 버튼에 이름을 붙이는 작은 검은 알약(12px). 포인터나 키보드가 오면 뜨고, 말만 한다:
 * 포인터는 툴팁을 지나 그 아래에 닿고(`pointer-events: none`), 포인터가 떠나면 닫힌다. 뜰 때만 만들어진다.
 */
export function Tooltip({ label, shortcut, side = "top", children }: TooltipProps) {
	return (
		<BaseTooltip.Root disableHoverablePopup>
			<BaseTooltip.Trigger render={children} />
			<BaseTooltip.Portal>
				<BaseTooltip.Positioner side={side} sideOffset={6} collisionPadding={8} className="mt-tooltip-positioner">
					<BaseTooltip.Popup className="mt-surface mt-text-caption mt-tooltip">
						{label}
						{shortcut && <Shortcut keys={shortcut} />}
					</BaseTooltip.Popup>
				</BaseTooltip.Positioner>
			</BaseTooltip.Portal>
		</BaseTooltip.Root>
	);
}
