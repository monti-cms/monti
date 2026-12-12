import { Radio as BaseRadio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import type { ReactNode } from "react";

export interface SegmentedOption {
	value: string;
	label: ReactNode;
}

export interface SegmentedControlProps {
	/** 2~4개의 짧은 보기. */
	options: readonly SegmentedOption[];
	value?: string;
	defaultValue?: string;
	onValueChange?: (value: string) => void;
	disabled?: boolean;
	"aria-label": string;
}

/** 서로 배타적인 보기 전환(`시스템 | 밝게 | 어둡게`). 화살표 키로 옮겨 다닌다. */
export function SegmentedControl({ options, onValueChange, ...rest }: SegmentedControlProps) {
	return (
		<BaseRadioGroup
			{...rest}
			className="monti-segmented"
			onValueChange={(next) => {
				if (typeof next === "string") onValueChange?.(next);
			}}
		>
			{options.map((option) => (
				<BaseRadio.Root key={option.value} value={option.value} className="monti-segment">
					{option.label}
				</BaseRadio.Root>
			))}
		</BaseRadioGroup>
	);
}
