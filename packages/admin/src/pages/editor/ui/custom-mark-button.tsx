import type { MarkDefinition } from "@monti-cms/core";
import { FloatingBarButton, Icon, Popover } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useCustomMark } from "./custom-mark.ts";
import { CustomMarkForm } from "./custom-mark-form.tsx";
import { useEditSession } from "./use-edit-session.ts";

/** 서식 막대의 맞춤 마크 하나. 이름은 말풍선으로 보인다. 고칠 속성이 없으면 누르는 즉시 켜고 끄고, 있으면 속성 창을 연다. */
export function CustomMarkButton({ editor, definition }: { editor: Editor; definition: MarkDefinition }) {
	const { session, open, close } = useEditSession();
	const { icon, label, size, form, active, toggle } = useCustomMark(editor, definition);
	if (!form.canEdit) {
		return (
			<FloatingBarButton label={label} pressed={active} onClick={toggle}>
				<Icon icon={icon} />
			</FloatingBarButton>
		);
	}
	const change = (next: boolean) => {
		if (next) return open();
		close();
		// 팝오버가 닫히면 여는 버튼이 아니라 본문으로 초점을 돌려보내 이어 쓸 수 있게 한다.
		editor.commands.focus();
	};
	return (
		<FloatingBarButton
			label={label}
			pressed={active}
			trigger={(button) => (
				<Popover
					trigger={button}
					label={label}
					size={size}
					open={session !== null}
					onOpenChange={change}
					restoreFocus={false}
				>
					<CustomMarkForm editor={editor} definition={definition} session={session} onDone={close} />
				</Popover>
			)}
		>
			<Icon icon={icon} />
		</FloatingBarButton>
	);
}
