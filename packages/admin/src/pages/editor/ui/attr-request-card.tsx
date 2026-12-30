import { Anchored, Button, FloatingCard } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { type AttrErrors, attrFields, changeAttrs, initialAttrs } from "../model/zod-attrs.ts";
import { AttrFields } from "./attr-fields.tsx";
import type { AttrRequest } from "./engine/body-host.tsx";
import { useFloatingEscape, useOutsidePress } from "./engine/use-dismiss.ts";

/** 필수 속성을 받아야 넣을 수 있는 맞춤 블록의 입력 창. 올바른 값을 낼 때까지 본문은 그대로다. */
export function AttrRequestCard({
	editor,
	request: { custom, anchor, onSubmit },
	onClose,
}: {
	editor: Editor;
	request: AttrRequest;
	onClose: () => void;
}) {
	const m = useMessages().editor.custom;
	const [attrs, setAttrs] = useState(() => initialAttrs(custom).attrs);
	const [errors, setErrors] = useState<AttrErrors | null>(null);
	const [form, setForm] = useState<HTMLFormElement | null>(null);
	const cancel = () => {
		onClose();
		editor.commands.focus();
	};
	useFloatingEscape(editor, cancel);
	useOutsidePress(form, true, onClose);
	const first = useRef(true);
	useEffect(() => {
		if (!form || !first.current) return;
		first.current = false;
		// 메뉴에서 고른 뒤 본문이 다음 프레임에 초점을 되찾으므로 그 뒤에 옮긴다.
		requestAnimationFrame(() => form.querySelector<HTMLElement>("input, textarea, button")?.focus());
	}, [form]);

	const change = (name: string, value: unknown) => {
		const next = changeAttrs(custom, attrs, { [name]: value }, m);
		setAttrs(next.attrs);
		if (errors) setErrors(next.errors);
	};
	const submit = (event: FormEvent) => {
		event.preventDefault();
		event.stopPropagation();
		const next = changeAttrs(custom, attrs, {}, m);
		setErrors(next.errors);
		if (next.errors) return;
		onClose();
		onSubmit(next.attrs);
	};
	const keepComposing = (event: KeyboardEvent) => {
		if (event.key === "Enter" && isComposingKey(event.nativeEvent)) event.preventDefault();
	};
	return (
		<Anchored anchor={anchor} place="below-start" within={editor.view.dom.parentElement}>
			<FloatingCard>
				<form
					ref={setForm}
					aria-label={custom.type}
					noValidate
					onSubmit={submit}
					onKeyDown={keepComposing}
					className="flex w-64 flex-col gap-3 p-2"
				>
					<p className="m-0 truncate font-semibold text-type-body">{custom.type}</p>
					<AttrFields fields={attrFields(custom)} attrs={attrs} errors={errors} onChange={change} />
					<div className="flex justify-end">
						<Button type="submit" variant="primary" size="sm">
							{m.insert}
						</Button>
					</div>
				</form>
			</FloatingCard>
		</Anchored>
	);
}
