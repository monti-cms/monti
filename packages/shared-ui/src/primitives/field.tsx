import { Field as BaseField } from "@base-ui/react/field";
import type { ReactNode } from "react";

/** 필수 표시: 라벨 끝, 글자 뒤 2px의 빨간 `*`. 장식이다: 컨트롤 자체가 `required`를 가진다. */
function RequiredMark() {
	return (
		<span className="mt-required" aria-hidden="true">
			*
		</span>
	);
}

export interface LabelProps {
	children: ReactNode;
	/** 이 라벨이 이름을 붙이는 컨트롤의 id. `Field` 안에서는 저절로 이어진다. */
	htmlFor?: string;
	/** 비워 둘 수 있는 칸이 있는 폼에서, 채워야 하는 칸의 라벨 끝에 빨간 `*`. */
	required?: boolean;
	/** 라벨을 화면 읽기에만 남긴다. */
	hidden?: boolean;
}

/** 칸 위의 이름: sans 12(`caption`), `fg-subtle`. 줄 높이 16px로 고정되어 라벨 줄이 바뀌어도 아래 칸이 움직이지 않는다. */
export function Label({ children, htmlFor, required, hidden }: LabelProps) {
	return (
		<label className={hidden ? "mt-sr-only" : "mt-label mt-text-caption"} htmlFor={htmlFor}>
			{children}
			{required && <RequiredMark />}
		</label>
	);
}

export interface FieldProps {
	/** 칸의 이름(위). */
	label: ReactNode;
	/** 라벨 줄 끝의 글자 버튼(되돌리기, ✦ 채우기). 라벨 줄 높이(16px)를 넘지 않는다. */
	labelAction?: ReactNode;
	/** 칸 하나(`Input`, `Textarea`, `Select`, `SecretInput`). 라벨과 설명이 저절로 이어진다. */
	children: ReactNode;
	/** 꼭 알아야 할 설명 한 줄(오류가 없는 동안 그 줄에 흐리게). */
	description?: ReactNode;
	/**
	 * 보낸 값에 대한 오류 한 줄. 오류가 올 수 있는 칸은 쉴 때 `null`을 준다: 그 줄의 자리를 지켜, 오류가 떠도 아래가 움직이지 않는다.
	 * 설명이 있으면 같은 자리에서 오류로 바뀐다.
	 */
	error?: ReactNode | null;
	required?: boolean;
	disabled?: boolean;
}

/**
 * 라벨 달린 칸: 라벨(12px), 4px 아래 칸, 그 아래 4px에 설명이나 오류의 한 줄(16px). 설명 · 오류 줄은 `description`이나
 * `error`(null 포함)가 있으면 늘 자리를 차지하므로, 오류가 오고 가도 칸과 아래의 것이 움직이지 않는다.
 */
export function Field({ label, labelAction, children, description, error, required, disabled }: FieldProps) {
	const failing = error !== undefined && error !== null && error !== false;
	const note = description !== undefined || error !== undefined;
	return (
		<BaseField.Root className="mt-form-field" invalid={failing} disabled={disabled}>
			<div className="mt-form-field-label">
				<BaseField.Label className="mt-label mt-text-caption">
					{label}
					{required && <RequiredMark />}
				</BaseField.Label>
				{labelAction}
			</div>
			{children}
			{note && (
				<div className="mt-form-field-note mt-text-caption">
					{failing ? (
						<BaseField.Error className="mt-form-field-error" match role="alert">
							{error}
						</BaseField.Error>
					) : (
						description !== undefined && (
							<BaseField.Description className="mt-form-field-description">{description}</BaseField.Description>
						)
					)}
				</div>
			)}
		</BaseField.Root>
	);
}
