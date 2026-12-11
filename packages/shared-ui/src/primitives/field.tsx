import { Field as BaseField } from "@base-ui/react/field";
import { Input as BaseInput } from "@base-ui/react/input";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "../lib/cx.ts";

export interface FieldProps {
	label?: ReactNode;
	help?: ReactNode;
	/** 오류 문구. 있으면 칸 테두리가 오류 색이 된다. */
	error?: ReactNode;
	className?: string;
	children: ReactNode;
}

/** 라벨, 칸, 도움말 문구를 묶는다. 칸은 안에 Input, Textarea, Select를 넣는다. */
export function Field({ label, help, error, className, children }: FieldProps) {
	return (
		<BaseField.Root className={cx("monti-field", className)} invalid={Boolean(error)}>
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

export interface InputProps extends Omit<ComponentProps<typeof BaseInput>, "className"> {
	/** AI가 채운 값이면 값 글자가 AI 색이 된다. */
	ai?: boolean;
	className?: string;
}

export function Input({ ai, className, ...rest }: InputProps) {
	return <BaseInput {...rest} className={cx("monti-input", className)} data-ai={ai || undefined} />;
}

export interface TextareaProps extends ComponentProps<"textarea"> {
	ai?: boolean;
}

export function Textarea({ ai, className, ...rest }: TextareaProps) {
	return <textarea {...rest} className={cx("monti-textarea", className)} data-ai={ai || undefined} />;
}
