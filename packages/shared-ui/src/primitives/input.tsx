import { Field as BaseField } from "@base-ui/react/field";
import { Input as BaseInput } from "@base-ui/react/input";
import { type ComponentProps, type ReactNode, useState } from "react";
import { View, ViewOff } from "../icons.ts";
import { withoutEscapes } from "./closed.ts";
import { IconButton, IconButtonContext, type IconButtonSize } from "./icon-button.tsx";
import { useUiLabels } from "./labels.tsx";

/** 입력 칸의 높이: 같은 이름의 버튼과 같다(`lg` 36 · `md` 32 · `sm` 28). */
export type FieldSize = "lg" | "md" | "sm";

/** 칸 끝 컨트롤은 칸보다 한 단계 작다(36 → 28, 32 → 24, 28 → 24). */
const ACTION_SIZE: Record<FieldSize, IconButtonSize> = { lg: "sm", md: "xs", sm: "xs" };

interface FieldLook {
	/** 높이(기본 `md` 32px). */
	size?: FieldSize;
	/** 틀린 값: 빨간 밑줄이 늘 보인다. `Field`의 `error`가 있으면 저절로 켜진다. */
	invalid?: boolean;
	/** 기계가 읽는 값(주소, 식별자): 친 글자는 mono, 자리 글자는 sans. */
	mono?: boolean;
	/** `ai`: 어시스턴트가 쓰고 아무도 건드리지 않은 값(파란 글자, 1.5px 파란 밑줄). */
	tone?: "ai";
	/** 줄 끝의 컨트롤(보통 `IconButton` 하나): 칸보다 한 단계 작게 서고, 밑줄은 그 아래까지 이어진다. */
	action?: ReactNode;
}

/** 밑줄 칸의 틀: 쉴 때 옅은 밑줄(읽기 전용은 선 없음), 가리키면 옅은 면을 더하고, 포커스면 잉크 밑줄. 상태는 그림자(밑줄)와 바탕만 바꾼다. */
function FieldFrame({
	size,
	invalid,
	mono,
	tone,
	action,
	disabled,
	readOnly,
	multiline,
	children,
}: FieldLook & { size: FieldSize; disabled?: boolean; readOnly?: boolean; multiline?: boolean; children: ReactNode }) {
	return (
		<div
			className="mt-field"
			data-size={size}
			data-invalid={invalid || undefined}
			data-mono={mono || undefined}
			data-tone={tone}
			data-disabled={disabled || undefined}
			data-readonly={readOnly || undefined}
			data-multiline={multiline || undefined}
		>
			{children}
			{action !== undefined && (
				<span className="mt-field-action">
					<IconButtonContext value={{ size: ACTION_SIZE[size] }}>{action}</IconButtonContext>
				</span>
			)}
		</div>
	);
}

type Closed = "className" | "style" | "render" | "size";

export interface InputProps extends Omit<BaseInput.Props, Closed>, FieldLook {}

/** 한 줄 입력 칸: 상자 없이 밑줄 하나(monti의 평평한 칸). 글자는 칸 상자에서 8px 안에 서고, 어떤 상태에서도 움직이지 않는다. */
export function Input({ size = "md", invalid, mono, tone, action, ...props }: InputProps) {
	return (
		<FieldFrame
			size={size}
			invalid={invalid}
			mono={mono}
			tone={tone}
			action={action}
			disabled={props.disabled}
			readOnly={props.readOnly}
		>
			<BaseInput className="mt-field-input" aria-invalid={invalid || undefined} {...withoutEscapes(props)} />
		</FieldFrame>
	);
}

export interface TextareaProps
	extends Omit<ComponentProps<"textarea">, "className" | "style" | "rows">,
		Omit<FieldLook, "size"> {
	/** `md` 14/20(기본), `sm` 13/20(좁은 패널). 한 줄일 때 같은 이름의 입력 칸과 높이가 같다. */
	size?: "md" | "sm";
	/** 적어도 보이는 줄 수. 글이 길어지면 커진다. */
	rows?: number;
}

/** 여러 줄 입력 칸: `Input`과 같은 밑줄. 한 줄 높이에서 시작해 글만큼 아래로 자란다. 끝 컨트롤은 첫 줄 높이에 선다. */
export function Textarea({ size = "md", rows = 1, invalid, mono, tone, action, ...props }: TextareaProps) {
	return (
		<FieldFrame
			size={size}
			invalid={invalid}
			mono={mono}
			tone={tone}
			action={action}
			disabled={props.disabled}
			readOnly={props.readOnly}
			multiline
		>
			<BaseField.Control
				className="mt-field-input"
				aria-invalid={invalid || undefined}
				{...(withoutEscapes(props) as BaseField.Control.Props)}
				render={<textarea rows={rows} />}
			/>
		</FieldFrame>
	);
}

export interface SecretInputProps extends Omit<InputProps, "mono" | "action" | "type" | "tone"> {
	/** `key`(기본): mono, 자동 채우기 없음. `password`: 본문 글꼴, 브라우저의 비밀번호 관리자가 채운다. */
	kind?: "key" | "password";
	/** 눈 버튼의 이름(보기 / 가리기). 없으면 UiLabels. */
	showLabel?: string;
	hideLabel?: string;
}

/** 가려서 치는 값(API 키, 비밀번호): 끝의 눈 버튼이 방금 친 값을 보이고 가린다. 눈은 눌린 바탕을 남기지 않고 아이콘과 이름이 상태를 말한다. */
export function SecretInput({ kind = "key", showLabel, hideLabel, autoComplete, ...props }: SecretInputProps) {
	const labels = useUiLabels();
	const [shown, setShown] = useState(false);
	return (
		<Input
			{...props}
			type={shown ? "text" : "password"}
			mono={kind === "key"}
			autoComplete={kind === "key" ? "off" : autoComplete}
			spellCheck={false}
			action={
				<IconButton
					label={shown ? (hideLabel ?? labels.hide) : (showLabel ?? labels.show)}
					onClick={() => setShown(!shown)}
					disabled={props.disabled}
				>
					{shown ? <ViewOff /> : <View />}
				</IconButton>
			}
		/>
	);
}
