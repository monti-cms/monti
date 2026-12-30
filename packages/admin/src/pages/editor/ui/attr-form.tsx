import { type FormEvent, type KeyboardEvent, type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { type AttrDefinition, type AttrErrors, attrFields, changeAttrs } from "../model/zod-attrs.ts";
import { AttrFields } from "./attr-fields.tsx";

export interface AttrFormProps {
	/** 칸 묶음의 이름. 없으면 정의의 `type`이다. */
	label?: string;
	definition: AttrDefinition;
	/** 처음 보일 속성. 칸이 없는 속성도 그대로 돌려준다. */
	initial: Readonly<Record<string, unknown>>;
	/** 정의에 맞는 속성을 한 번 더 검사한다. 돌려준 오류가 있으면 내지 않고 칸에 보인다. */
	check?: (attrs: Record<string, unknown>) => AttrErrors | null;
	/** 검사를 통과한 속성을 준다. */
	onSubmit: (attrs: Record<string, unknown>) => void;
	/** 칸 아래의 단추들. 내는 단추는 `type="submit"`이다. */
	children: ReactNode;
	ref?: Ref<HTMLFormElement>;
}

/** 맞춤 블록이나 마크의 속성을 받아 한 번에 내는 칸들. 잘못된 값이면 내지 않고 까닭을 알리며 첫 오류 칸으로 간다. */
export function AttrForm({ label, definition, initial, check, onSubmit, children, ref }: AttrFormProps) {
	const m = useMessages().editor.custom;
	const [attrs, setAttrs] = useState(initial);
	const [errors, setErrors] = useState<AttrErrors | null>(null);
	/** 거절된 제출의 횟수. 같은 오류로 다시 거절돼도 초점과 알림이 다시 간다. */
	const [refusals, setRefusals] = useState(0);
	const fields = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (refusals > 0) fields.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
	}, [refusals]);

	const checked = (patch: Record<string, unknown>) => {
		const next = changeAttrs(definition, attrs, patch, m);
		return next.errors ? next : { ...next, errors: check?.(next.attrs) ?? null };
	};
	const change = (name: string, value: unknown) => {
		const next = checked({ [name]: value });
		setAttrs(next.attrs);
		if (errors) setErrors(next.errors);
	};
	const submit = (event: FormEvent) => {
		event.preventDefault();
		event.stopPropagation();
		const next = checked({});
		setErrors(next.errors);
		if (next.errors) setRefusals((was) => was + 1);
		else onSubmit(next.attrs);
	};
	const keepComposing = (event: KeyboardEvent) => {
		if (event.key === "Enter" && isComposingKey(event.nativeEvent)) event.preventDefault();
	};
	const spoken = Object.entries(errors ?? {}).flatMap(([name, reason]) => (name ? `${name}: ${reason}` : []));
	return (
		<form ref={ref} aria-label={label ?? definition.type} noValidate onSubmit={submit} onKeyDown={keepComposing}>
			<div ref={fields} className="flex flex-col gap-3">
				<AttrFields fields={attrFields(definition)} attrs={attrs} errors={errors} onChange={change} />
				{refusals > 0 && spoken.length > 0 ? (
					<p key={refusals} role="alert" className="sr-only">
						{spoken.join(", ")}
					</p>
				) : null}
				<div className="flex justify-end gap-2">{children}</div>
			</div>
		</form>
	);
}
