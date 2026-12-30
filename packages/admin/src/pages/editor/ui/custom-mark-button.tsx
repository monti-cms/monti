import type { MarkDefinition } from "@monti-cms/core";
import { Button, FloatingBarButton, Popover } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { attrFields, initialAttrs } from "../model/zod-attrs.ts";
import { AttrForm } from "./attr-form.tsx";
import { editBody } from "./engine/body-host.tsx";
import { applyCustomMark, removeCustomMark, selectedCustomMark } from "./engine/mark-edits.ts";

/** 서식 막대의 맞춤 마크 하나. 고칠 속성이 없으면 누르는 즉시 켜고 끄고, 있으면 속성 창을 연다. */
export function CustomMarkButton({ editor, definition }: { editor: Editor; definition: MarkDefinition }) {
	const m = useMessages().editor.custom;
	const { type } = definition;
	const [open, setOpen] = useState(false);
	const { active, attrs } = useEditorState({ editor, selector: () => selectedCustomMark(editor.state, type) });
	const fields = attrFields(definition).map(({ name }) => name);
	const apply = (next: Record<string, unknown>) => {
		// 칸의 값만 바꾼다. 고른 글자마다 이미 있던 다른 속성은 그대로 남는다.
		const patch = Object.fromEntries(fields.map((name) => [name, next[name]]));
		editBody(editor, (tr) => applyCustomMark(tr, type, patch));
		setOpen(false);
	};
	const remove = () => {
		editBody(editor, (tr) => removeCustomMark(tr, type));
		setOpen(false);
	};
	if (fields.length === 0) {
		return (
			<FloatingBarButton label={type} named pressed={active} onClick={active ? remove : () => apply({})}>
				{null}
			</FloatingBarButton>
		);
	}
	const change = (next: boolean) => {
		setOpen(next);
		// 팝오버가 닫히면 여는 버튼이 아니라 본문으로 초점을 돌려보내 이어 쓸 수 있게 한다.
		if (!next) editor.commands.focus();
	};
	return (
		<FloatingBarButton
			label={type}
			named
			pressed={active}
			trigger={(button) => (
				<Popover trigger={button} title={type} size="md" open={open} onOpenChange={change} restoreFocus={false}>
					<AttrForm definition={definition} initial={attrs ?? initialAttrs(definition).attrs} onSubmit={apply}>
						{attrs ? (
							<Button variant="quiet" size="sm" onClick={remove}>
								{m.removeMark}
							</Button>
						) : null}
						<Button type="submit" variant="primary" size="sm">
							{m.applyMark}
						</Button>
					</AttrForm>
				</Popover>
			)}
		>
			{null}
		</FloatingBarButton>
	);
}
