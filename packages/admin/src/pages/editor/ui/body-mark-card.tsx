import type { MarkDefinition } from "@monti-cms/core";
import { Anchored, FloatingCard, MarkCard } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { markSummary } from "../model/mark-form.ts";
import { useCustomMark } from "./custom-mark.ts";
import { CustomMarkForm } from "./custom-mark-form.tsx";
import { textAnchor } from "./engine/floating-position.ts";
import { markAround } from "./engine/mark-edits.ts";
import { useFloatingEscape } from "./engine/use-dismiss.ts";
import { useEditSession } from "./use-edit-session.ts";

export interface BodyMarkCardProps {
	editor: Editor;
	/** 마크가 걸린 글자의 자리. */
	pos: number;
	definition: MarkDefinition;
	onClose: () => void;
}

/** 커서가 놓인 맞춤 마크의 카드. `수정`을 누르면 그 자리에서 속성을 고친다. 고칠 방법이 없는 마크면 속성을 보고 빼기만 한다. */
export function BodyMarkCard({ editor, pos, definition, onClose }: BodyMarkCardProps) {
	const m = useMessages().editor.custom;
	const { session, open, close } = useEditSession();
	const range = useEditorState({ editor, selector: ({ editor: now }) => markAround(now.state, pos, definition.type) });
	const mark = useCustomMark(editor, definition, pos);
	useFloatingEscape(editor, () => {
		if (session) close();
		else onClose();
		editor.commands.focus();
	});
	if (!range) return null;
	const form = (
		<CustomMarkForm editor={editor} definition={definition} at={pos} session={session} onDone={close} takeFocus />
	);
	return (
		<Anchored
			anchor={textAnchor(editor.view, range.from, range.to)}
			place="below-start"
			within={editor.view.dom.parentElement}
		>
			{session ? (
				<FloatingCard>{mark.size === "md" ? <div className="w-64 p-2">{form}</div> : form}</FloatingCard>
			) : (
				<MarkCard
					icon={mark.icon}
					name={mark.label}
					value={markSummary(mark.form, mark.attrs ?? {})}
					labels={{ edit: m.editMark, remove: m.removeMark }}
					onEdit={mark.form.canEdit ? open : undefined}
					onRemove={mark.remove}
				/>
			)}
		</Anchored>
	);
}
