import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Radio as BaseRadio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { Check, Minus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { AiMark } from "./ai.tsx";
import { Icon } from "./icon.tsx";

export interface CheckboxProps
	extends Omit<ComponentProps<typeof BaseCheckbox.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** AI가 바꾼 값이면 라벨 뒤에 말랑별이 선다. */
	ai?: boolean;
}

export function Checkbox({ label, ai, ...rest }: CheckboxProps) {
	const box = (
		<BaseCheckbox.Root {...rest} className="monti-check">
			<BaseCheckbox.Indicator className="monti-check-indicator" keepMounted={false}>
				<Icon icon={rest.indeterminate ? Minus : Check} size="sm" />
			</BaseCheckbox.Indicator>
		</BaseCheckbox.Root>
	);
	return label ? (
		<label className="monti-option" data-disabled={rest.disabled || undefined}>
			{box}
			{label}
			{ai ? <AiMark /> : null}
		</label>
	) : (
		box
	);
}

export interface SwitchProps extends Omit<ComponentProps<typeof BaseSwitch.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** AI가 바꾼 값이면 라벨 뒤에 말랑별이 선다. */
	ai?: boolean;
}

export function Switch({ label, ai, ...rest }: SwitchProps) {
	const control = (
		<BaseSwitch.Root {...rest} className="monti-switch">
			<BaseSwitch.Thumb className="monti-switch-thumb" />
		</BaseSwitch.Root>
	);
	return label ? (
		<label className="monti-option" data-disabled={rest.disabled || undefined}>
			{control}
			{label}
			{ai ? <AiMark /> : null}
		</label>
	) : (
		control
	);
}

export function RadioGroup(props: Omit<ComponentProps<typeof BaseRadioGroup>, "className" | "style">) {
	return <BaseRadioGroup {...props} className="monti-radio-group" />;
}

export interface RadioProps extends Omit<ComponentProps<typeof BaseRadio.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
}

export function Radio({ label, ...rest }: RadioProps) {
	return (
		<label className="monti-option" data-disabled={rest.disabled || undefined}>
			<BaseRadio.Root {...rest} className="monti-radio">
				<BaseRadio.Indicator className="monti-radio-dot" />
			</BaseRadio.Root>
			{label}
		</label>
	);
}
