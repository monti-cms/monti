import { Select } from "@monti-cms/ui";
import type { ComponentProps } from "react";

type OptionalSelectProps = Omit<ComponentProps<typeof Select>, "value" | "defaultValue" | "onValueChange"> & {
	value: string | undefined;
	noneLabel?: string;
	onValueChange: (value: string | undefined) => void;
};

/** 값 없는 선택지에는 현재 선택값과 실제 선택지 어디에도 없는 UI 전용 값을 준다. */
export function OptionalSelect({ value, options, noneLabel, onValueChange, ...props }: OptionalSelectProps) {
	const used = new Set(options.map((option) => option.value));
	let empty = "__none__";
	while (used.has(empty) || value === empty) empty += "_";
	return (
		<Select
			{...props}
			value={value ?? (noneLabel === undefined ? null : empty)}
			options={noneLabel === undefined ? options : [{ value: empty, label: noneLabel }, ...options]}
			onValueChange={(next) => onValueChange(next === empty ? undefined : next)}
		/>
	);
}
