import { Children, type ReactNode } from "react";
import { Close } from "../icons.ts";
import { useUiLabels } from "./labels.tsx";

export interface ChipProps {
	children: ReactNode;
	size?: "default" | "sm";
	onRemove?: () => void;
	removeLabel?: string;
	proposal?: boolean;
	disabled?: boolean;
}

/** 켜진 조건이나 고른 값을 보여 주는 칩이다. */
export function Chip({
	children,
	size = "default",
	onRemove,
	removeLabel,
	proposal = false,
	disabled = false,
}: ChipProps) {
	const labels = useUiLabels();
	const content = Children.toArray(children);
	if (!content.some((child) => typeof child !== "string" || child.trim().length > 0)) return null;
	return (
		<span
			className="mt-chip"
			data-size={size}
			data-proposal={proposal || undefined}
			data-disabled={disabled || undefined}
		>
			{proposal && (
				<span className="mt-chip-spark" aria-hidden="true">
					✦
				</span>
			)}
			<span>{children}</span>
			{onRemove && !disabled && (
				<button className="mt-chip-remove" type="button" aria-label={removeLabel ?? labels.remove} onClick={onRemove}>
					<Close aria-hidden="true" />
				</button>
			)}
		</span>
	);
}
