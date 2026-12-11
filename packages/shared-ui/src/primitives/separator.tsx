import { Separator as BaseSeparator } from "@base-ui/react/separator";

export interface SeparatorProps {
	orientation?: "horizontal" | "vertical";
	length?: "full" | "control" | "bar";
	flush?: boolean;
	label?: string;
}

/** 행이나 도구 모음에서 두 묶음을 가르는 선이다. */
export function Separator({ orientation = "horizontal", length = "full", flush = false, label }: SeparatorProps) {
	if (label && orientation === "horizontal") {
		return (
			<div className="mt-separator-label">
				<BaseSeparator className="mt-separator" orientation="horizontal" />
				<span>{label}</span>
				<BaseSeparator className="mt-separator" orientation="horizontal" />
			</div>
		);
	}
	return (
		<BaseSeparator
			className="mt-separator"
			orientation={orientation}
			data-length={length}
			data-flush={flush || undefined}
		/>
	);
}
