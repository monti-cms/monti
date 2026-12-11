import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Radio as BaseRadio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import type { ReactNode } from "react";
import { CheckMark } from "./check-mark.tsx";

/** 고르는 줄의 높이: 같은 묶음의 입력 칸과 같은 단계다(`lg` 36 · `md` 32 · `sm` 28). */
export type OptionHeight = "lg" | "md" | "sm";

interface OptionText {
	/** 컨트롤 옆의 말(누르면 컨트롤이 눌린다). 없으면 컨트롤만 그린다(그때는 `aria-label`을 준다). */
	label?: ReactNode;
	/** 말 바로 뒤의 흐린 설명(그 선택이 무엇인지). */
	description?: ReactNode;
	/** 줄 끝의 흐린 mono 메모("148 posts"). */
	note?: ReactNode;
	/** 줄 높이(기본 `md` 32px). 컨트롤은 줄이지 않고 줄이 높이를 정한다. */
	height?: OptionHeight;
	/** 컨트롤을 줄 끝으로 민다(설정의 스위치 줄). */
	spread?: boolean;
}

/** 컨트롤, 말, 설명, 메모를 한 줄에 놓는다. 말을 누르면 컨트롤이 눌린다(label). */
function OptionRow({
	control,
	label,
	description,
	note,
	height = "md",
	spread,
	disabled,
}: OptionText & { control: ReactNode; disabled?: boolean }) {
	if (label === undefined) return control;
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: 컨트롤(Base UI의 button role)이 이 label 안에 있다.
		<label
			className="mt-option mt-text-body"
			data-height={height}
			data-spread={spread || undefined}
			data-disabled={disabled || undefined}
		>
			{!spread && control}
			<span className="mt-option-text">
				<span className="mt-option-label">{label}</span>
				{description !== undefined && <span className="mt-option-description">{description}</span>}
			</span>
			{note !== undefined && <span className="mt-option-note">{note}</span>}
			{spread && control}
		</label>
	);
}

interface ChoiceLook {
	disabled?: boolean;
	/** 더는 바꿀 수 없는 선택(적용한 제안): 흐리지 않고, 켜졌으면 회색으로 채운다. */
	readOnly?: boolean;
	/** 틀린 선택: 빨간 테와 빨간 고리를 모든 상태에서 지킨다. */
	invalid?: boolean;
	/** `ai`: 어시스턴트가 골랐고 아무도 건드리지 않은 선택(파랑). */
	tone?: "ai";
	name?: string;
	"aria-label"?: string;
}

export interface CheckboxProps extends OptionText, ChoiceLook {
	checked?: boolean;
	defaultChecked?: boolean;
	onCheckedChange?: (checked: boolean) => void;
	/** 일부만 켜진 상태(전체 선택): ✓ 대신 막대. */
	indeterminate?: boolean;
	value?: string;
}

/** 체크박스: 16px, 4px 모서리, 켜지면 ✓(색만으로 말하지 않는다). 가리키면 상자 둘레에 옅은 둥근 바탕. */
export function Checkbox({
	label,
	description,
	note,
	height,
	spread,
	checked,
	defaultChecked,
	onCheckedChange,
	indeterminate,
	disabled,
	readOnly,
	invalid,
	tone,
	name,
	value,
	"aria-label": ariaLabel,
}: CheckboxProps) {
	const control = (
		<BaseCheckbox.Root
			className="mt-check mt-checkbox"
			checked={checked}
			defaultChecked={defaultChecked}
			onCheckedChange={onCheckedChange ? (next) => onCheckedChange(next) : undefined}
			indeterminate={indeterminate}
			disabled={disabled}
			readOnly={readOnly}
			name={name}
			value={value}
			aria-invalid={invalid || undefined}
			aria-label={ariaLabel}
			data-tone={tone}
		>
			<BaseCheckbox.Indicator
				className="mt-check-indicator"
				render={(props, state) => (
					<span {...props}>
						<CheckMark mixed={state.indeterminate} />
					</span>
				)}
			/>
		</BaseCheckbox.Root>
	);
	return (
		<OptionRow
			control={control}
			label={label}
			description={description}
			note={note}
			height={height}
			spread={spread}
			disabled={disabled}
		/>
	);
}

export interface SwitchProps extends OptionText, ChoiceLook {
	checked?: boolean;
	defaultChecked?: boolean;
	onCheckedChange?: (checked: boolean) => void;
}

/** 바로 적용되는 켜기 · 끄기: 34 × 20 트랙, 16px 손잡이(꺼지면 왼쪽, 켜지면 오른쪽). */
export function Switch({
	label,
	description,
	note,
	height,
	spread,
	checked,
	defaultChecked,
	onCheckedChange,
	disabled,
	readOnly,
	invalid,
	tone,
	name,
	"aria-label": ariaLabel,
}: SwitchProps) {
	const control = (
		<BaseSwitch.Root
			className="mt-switch"
			checked={checked}
			defaultChecked={defaultChecked}
			onCheckedChange={onCheckedChange ? (next) => onCheckedChange(next) : undefined}
			disabled={disabled}
			readOnly={readOnly}
			name={name}
			aria-invalid={invalid || undefined}
			aria-label={ariaLabel}
			data-tone={tone}
		>
			<BaseSwitch.Thumb className="mt-switch-thumb" />
		</BaseSwitch.Root>
	);
	return (
		<OptionRow
			control={control}
			label={label}
			description={description}
			note={note}
			height={height}
			spread={spread}
			disabled={disabled}
		/>
	);
}

export interface RadioItem<T extends string> {
	value: T;
	label: ReactNode;
	description?: ReactNode;
	note?: ReactNode;
	disabled?: boolean;
}

export interface RadioGroupProps<T extends string> extends Omit<ChoiceLook, "name"> {
	/** 선택지들: 한 줄에 하나, 줄 사이 4px. */
	items: readonly RadioItem<T>[];
	value?: T;
	defaultValue?: T;
	onValueChange?: (value: T) => void;
	/** 줄 높이(기본 `md` 32px). */
	height?: OptionHeight;
	name?: string;
}

/** 처리 방법 하나를 고르는 라디오 줄들: 16px 동그라미, 골랐으면 잉크로 채운 고리. */
export function RadioGroup<T extends string>({
	items,
	value,
	defaultValue,
	onValueChange,
	height = "md",
	disabled,
	readOnly,
	invalid,
	tone,
	name,
	"aria-label": ariaLabel,
}: RadioGroupProps<T>) {
	return (
		<BaseRadioGroup
			className="mt-radio-group"
			value={value}
			defaultValue={defaultValue}
			onValueChange={onValueChange ? (next) => onValueChange(next as T) : undefined}
			disabled={disabled}
			readOnly={readOnly}
			name={name}
			aria-label={ariaLabel}
			aria-invalid={invalid || undefined}
		>
			{items.map((item) => (
				<OptionRow
					key={item.value}
					label={item.label}
					description={item.description}
					note={item.note}
					height={height}
					disabled={disabled || item.disabled}
					control={
						<BaseRadio.Root className="mt-radio" value={item.value} disabled={item.disabled} data-tone={tone}>
							<BaseRadio.Indicator className="mt-radio-dot" />
						</BaseRadio.Root>
					}
				/>
			))}
		</BaseRadioGroup>
	);
}
