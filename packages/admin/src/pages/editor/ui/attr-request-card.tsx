import { Anchored, Button, FloatingCard } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { initialAttrs } from "../model/zod-attrs.ts";
import { AttrForm } from "./attr-form.tsx";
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
	const [form, setForm] = useState<HTMLFormElement | null>(null);
	useFloatingEscape(editor, () => {
		onClose();
		editor.commands.focus();
	});
	useOutsidePress(form, true, onClose);
	const first = useRef(true);
	useEffect(() => {
		if (!form || !first.current) return;
		first.current = false;
		// 메뉴에서 고른 뒤 본문이 다음 프레임에 초점을 되찾으므로 그 뒤에 옮긴다.
		requestAnimationFrame(() => form.querySelector<HTMLElement>("input, textarea, button")?.focus());
	}, [form]);

	const submit = (attrs: Record<string, unknown>) => {
		onClose();
		onSubmit(attrs);
	};
	return (
		<Anchored anchor={anchor} place="below-start" overPanels within={editor.view.dom.parentElement}>
			<FloatingCard>
				<div className="flex w-64 flex-col gap-3 p-2">
					<p className="m-0 truncate font-semibold text-type-body">{custom.type}</p>
					<AttrForm ref={setForm} definition={custom} initial={initialAttrs(custom).attrs} onSubmit={submit}>
						<Button type="submit" variant="primary" size="sm">
							{m.insert}
						</Button>
					</AttrForm>
				</div>
			</FloatingCard>
		</Anchored>
	);
}
