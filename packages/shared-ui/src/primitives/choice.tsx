import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Radio as BaseRadio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { Check, Minus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "../lib/cx.ts";
import { Icon } from "./icon.tsx";

export interface CheckboxProps extends Omit<ComponentProps<typeof BaseCheckbox.Root>, "className" | "children"> {
	label?: ReactNode;
}

export function Checkbox({ label, ...rest }: CheckboxProps) {
	const box = (
		<BaseCheckbox.Root {...rest} className="monti-check">
			<BaseCheckbox.Indicator keepMounted={false}>
				<Icon icon={rest.indeterminate ? Minus : Check} size="sm" />
			</BaseCheckbox.Indicator>
		</BaseCheckbox.Root>
	);
	return label ? (
		<label className="monti-option" data-disabled={rest.disabled || undefined}>
			{box}
			{label}
		</label>
	) : (
		box
	);
}

export interface SwitchProps extends Omit<ComponentProps<typeof BaseSwitch.Root>, "className" | "children"> {
	label?: ReactNode;
}

export function Switch({ label, ...rest }: SwitchProps) {
	const control = (
		<BaseSwitch.Root {...rest} className="monti-switch">
			<BaseSwitch.Thumb className="monti-switch-thumb" />
		</BaseSwitch.Root>
	);
	return label ? (
		<label className="monti-option" data-disabled={rest.disabled || undefined}>
			{control}
			{label}
		</label>
	) : (
		control
	);
}

export function RadioGroup({ className, ...rest }: ComponentProps<typeof BaseRadioGroup>) {
	return <BaseRadioGroup {...rest} className={cx("monti-radio-group", className as string | undefined)} />;
}

export interface RadioProps extends Omit<ComponentProps<typeof BaseRadio.Root>, "className" | "children"> {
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
