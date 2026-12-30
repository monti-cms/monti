import type { MarkDefinition } from "@monti-cms/core";
import { FloatingBarButton, Icon, Popover, PopoverItem } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { Check, Ellipsis } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { markView, useCustomMark } from "./custom-mark.ts";
import { CustomMarkForm } from "./custom-mark-form.tsx";
import { customMarkOn, selectedRanges } from "./engine/mark-edits.ts";
import { useEditSession } from "./use-edit-session.ts";

interface MarkItemProps {
	editor: Editor;
	definition: MarkDefinition;
	/** 속성 창을 열 마크를 골랐다. */
	onPick: () => void;
	onDone: () => void;
}

function MarkItem({ editor, definition, onPick, onDone }: MarkItemProps) {
	const { icon, label, form, active, toggle } = useCustomMark(editor, definition);
	const press = () => {
		toggle();
		onDone();
	};
	return (
		<PopoverItem selected={active} aria-pressed={active} onClick={form.canEdit ? onPick : press}>
			<Icon icon={icon} />
			<span className="min-w-0 flex-1 truncate">{label}</span>
			{active ? <Icon icon={Check} size="sm" /> : null}
		</PopoverItem>
	);
}

/** 서식 막대에 다 서지 못한 맞춤 마크들. 속성이 있는 마크를 고르면 같은 창이 그 마크의 속성 창이 된다. */
export function MoreMarks({ editor, definitions }: { editor: Editor; definitions: readonly MarkDefinition[] }) {
	const { more } = useMessages().editor.toolbar;
	const { editorMarks } = useSiteBlocks();
	const { session, open, close } = useEditSession();
	const [picked, setPicked] = useState<MarkDefinition | null>(null);
	const active = useEditorState({
		editor,
		selector: ({ editor: { state } }) =>
			definitions.some(({ type }) => customMarkOn(state.doc, selectedRanges(state.selection), type).active),
	});
	const view = picked && markView(editorMarks, picked);
	const change = (next: boolean) => {
		if (next) {
			setPicked(null);
			open();
		} else {
			close();
			editor.commands.focus();
		}
	};
	return (
		<FloatingBarButton
			label={more}
			pressed={active}
			trigger={(button) => (
				<Popover
					trigger={button}
					label={view?.label ?? more}
					size={view?.size}
					open={session !== null}
					onOpenChange={change}
					restoreFocus={false}
					initialFocus="popup"
				>
					{picked ? (
						<CustomMarkForm editor={editor} definition={picked} session={session} onDone={close} takeFocus />
					) : (
						<div className="flex w-54 flex-col gap-0.5">
							{definitions.map((each) => (
								<MarkItem
									key={each.type}
									editor={editor}
									definition={each}
									onPick={() => setPicked(each)}
									onDone={close}
								/>
							))}
						</div>
					)}
				</Popover>
			)}
		>
			<Icon icon={Ellipsis} />
		</FloatingBarButton>
	);
}
