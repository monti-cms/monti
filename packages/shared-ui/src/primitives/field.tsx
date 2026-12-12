import { Field as BaseField } from "@base-ui/react/field";
import { Input as BaseInput } from "@base-ui/react/input";
import type { ComponentProps, ReactNode } from "react";

export interface FieldProps {
	label?: ReactNode;
	help?: ReactNode;
	/** 오류 문구. 있으면 칸 테두리가 오류 색이 된다. */
	error?: ReactNode;
	children: ReactNode;
}

/** 라벨, 칸, 도움말 문구를 묶는다. 칸은 안에 Input, Textarea, Select를 넣는다. */
export function Field({ label, help, error, children }: FieldProps) {
	return (
		<BaseField.Root className="monti-field" invalid={Boolean(error)}>
			{label ? <BaseField.Label className="monti-field-label">{label}</BaseField.Label> : null}
			{children}
			{error ? (
				<BaseField.Error className="monti-field-help" data-error match>
					{error}
				</BaseField.Error>
			) : help ? (
				<BaseField.Description className="monti-field-help">{help}</BaseField.Description>
			) : null}
		</BaseField.Root>
	);
}

export interface InputProps extends Omit<ComponentProps<typeof BaseInput>, "className" | "style"> {
	/** AI가 채운 값이면 값 글자가 AI 색이 된다. */
	ai?: boolean;
}

export function Input({ ai, ...rest }: InputProps) {
	return <BaseInput {...rest} className="monti-input" data-ai={ai || undefined} />;
}

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "className" | "style"> {
	ai?: boolean;
}

export function Textarea({ ai, ...rest }: TextareaProps) {
	return <textarea {...rest} className="monti-textarea" data-ai={ai || undefined} />;
}
