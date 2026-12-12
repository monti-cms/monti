import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import type { ReactNode } from "react";

export interface SegmentedProps {
	value: string;
	onValueChange?: (value: string) => void;
	options: ReadonlyArray<{ value: string; label: ReactNode }>;
	"aria-label": string;
}

/** 서로 배타적인 선택지를 한 줄로. 고른 칸은 올라온 면이다. */
export function Segmented({ value, onValueChange, options, ...rest }: SegmentedProps) {
	return (
		<ToggleGroup
			className="monti-segmented"
			value={[value]}
			onValueChange={(next) => {
				const picked = next[0];
				if (picked) onValueChange?.(picked);
			}}
			aria-label={rest["aria-label"]}
		>
			{options.map((option) => (
				<Toggle key={option.value} value={option.value} className="monti-segment">
					{option.label}
				</Toggle>
			))}
		</ToggleGroup>
	);
}
