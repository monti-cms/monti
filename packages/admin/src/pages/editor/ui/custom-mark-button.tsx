import type { MarkDefinition } from "@monti-cms/core";
import { FloatingBarButton, Icon } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useCustomMark } from "./custom-mark.ts";

export interface CustomMarkButtonProps {
	editor: Editor;
	definition: MarkDefinition;
	/** 이 마크의 속성을 고치려 한다. */
	onEdit: () => void;
}

/** 서식 막대의 맞춤 마크 하나. 이름은 말풍선으로 보인다. 고칠 속성이 없으면 누르는 즉시 켜고 끄고, 있으면 막대가 속성 카드로 바뀐다. */
export function CustomMarkButton({ editor, definition, onEdit }: CustomMarkButtonProps) {
	const { icon, label, form, active, toggle } = useCustomMark(editor, definition);
	return (
		<FloatingBarButton label={label} pressed={active} onClick={form.canEdit ? onEdit : toggle}>
			<Icon icon={icon} />
		</FloatingBarButton>
	);
}
