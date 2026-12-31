"use client";

import { Button, Icon, Tooltip } from "@monti-cms/ui";
import type { LucideIcon } from "lucide-react";

export interface ToolButtonProps {
	icon: LucideIcon;
	label: string;
	/** 켜고 끄는 단추면 지금 켜져 있는지. */
	pressed?: boolean;
	/** 여닫는 단추면 지금 펼쳐져 있는지와, 여닫는 요소의 `id`. */
	expanded?: boolean;
	controls?: string;
	disabled?: boolean;
	onClick: () => void;
}

/** 본문의 블록을 고치는 작은 아이콘 단추. */
export function ToolButton(props: ToolButtonProps) {
	const { icon: ToolIcon, label, pressed, expanded, controls, disabled, onClick } = props;
	return (
		<Tooltip label={label}>
			<Button
				variant={pressed ? "secondary" : "quiet"}
				size="xs"
				iconOnly
				aria-label={label}
				aria-pressed={pressed}
				aria-expanded={expanded}
				aria-controls={controls}
				disabled={disabled}
				onClick={onClick}
			>
				<Icon icon={ToolIcon} size="sm" />
			</Button>
		</Tooltip>
	);
}
