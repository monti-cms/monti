import type { MarkDefinition } from "@monti-cms/core";
import { FloatingBarButton, Popover } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useState } from "react";
import { CustomMarkForm, isToggle, useCustomMark } from "./custom-mark-form.tsx";

/** 서식 막대의 맞춤 마크 하나. 고칠 속성이 없으면 누르는 즉시 켜고 끄고, 있으면 속성 창을 연다. */
export function CustomMarkButton({ editor, definition }: { editor: Editor; definition: MarkDefinition }) {
	const { type } = definition;
	const [open, setOpen] = useState(false);
	const { active, apply, remove } = useCustomMark(editor, definition);
	if (isToggle(definition)) {
		return (
			<FloatingBarButton label={type} named pressed={active} onClick={active ? remove : () => apply()}>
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
					<CustomMarkForm editor={editor} definition={definition} onDone={() => setOpen(false)} />
				</Popover>
			)}
		>
			{null}
		</FloatingBarButton>
	);
}
