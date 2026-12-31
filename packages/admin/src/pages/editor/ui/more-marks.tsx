import type { MarkDefinition } from "@monti-cms/core";
import { FloatingBarButton, Icon, Popover, PopoverItem } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { Check, Ellipsis } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useCustomMark } from "./custom-mark.ts";
import { customMarkOn, selectedRanges } from "./engine/mark-edits.ts";

interface MarkItemProps {
	editor: Editor;
	definition: MarkDefinition;
	/** 이 마크의 속성을 고치거나 사이트가 준 일(`onAction`)을 하려 한다. */
	onEdit: () => void;
	/** 켜거나 껐다. */
	onDone: () => void;
}

function MarkItem({ editor, definition, onEdit, onDone }: MarkItemProps) {
	const { icon, label, form, active, toggle, onAction } = useCustomMark(editor, definition);
	const press = () => {
		toggle();
		onDone();
	};
	return (
		<PopoverItem selected={active} aria-pressed={active} onClick={onAction || form.canEdit ? onEdit : press}>
			<Icon icon={icon} />
			<span className="min-w-0 flex-1 truncate">{label}</span>
			{active ? <Icon icon={Check} size="sm" /> : null}
		</PopoverItem>
	);
}

export interface MoreMarksProps {
	editor: Editor;
	definitions: readonly MarkDefinition[];
	/** 속성을 고칠 마크를 골랐다. */
	onEdit: (type: string) => void;
}

/** 서식 막대에 다 서지 못한 맞춤 마크들. 속성이 있는 마크를 고르면 목록이 닫히고 막대가 그 마크의 속성 카드로 바뀐다. */
export function MoreMarks({ editor, definitions, onEdit }: MoreMarksProps) {
	const { more } = useMessages().editor.toolbar;
	const [open, setOpen] = useState(false);
	const active = useEditorState({
		editor,
		selector: ({ editor: { state } }) =>
			definitions.some(({ type }) => customMarkOn(state.doc, selectedRanges(state.selection), type).active),
	});
	const change = (next: boolean) => {
		setOpen(next);
		// 목록이 닫히면 여는 버튼이 아니라 본문으로 초점을 돌려보내 이어 쓸 수 있게 한다.
		if (!next) editor.commands.focus();
	};
	return (
		<FloatingBarButton
			label={more}
			pressed={active}
			trigger={(button) => (
				<Popover
					trigger={button}
					label={more}
					align="end"
					open={open}
					onOpenChange={change}
					restoreFocus={false}
					initialFocus="popup"
				>
					<div className="flex w-54 flex-col gap-0.5">
						{definitions.map((each) => (
							<MarkItem
								key={each.type}
								editor={editor}
								definition={each}
								onEdit={() => {
									setOpen(false);
									onEdit(each.type);
								}}
								onDone={() => setOpen(false)}
							/>
						))}
					</div>
				</Popover>
			)}
		>
			<Icon icon={Ellipsis} />
		</FloatingBarButton>
	);
}
