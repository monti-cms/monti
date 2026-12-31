"use client";

import type { LucideIcon } from "lucide-react";

export interface ToolButtonProps {
	icon: LucideIcon;
	label: string;
	/** 켜고 끄는 단추면 지금 켜져 있는지. */
	pressed?: boolean;
	onClick: () => void;
}

/** 본문의 블록을 고치는 작은 아이콘 단추. */
export function ToolButton({ icon: ToolIcon, label, pressed, onClick }: ToolButtonProps) {
	return (
		<button
			type="button"
			className="monti-block-tool"
			aria-label={label}
			title={label}
			aria-pressed={pressed}
			onClick={onClick}
		>
			<ToolIcon aria-hidden="true" />
		</button>
	);
}
