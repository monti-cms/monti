import type { MarkDefinition } from "@monti-cms/core";
import { FloatingBarButton, Icon, Popover, PopoverItem } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { Check, Ellipsis } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { markLook } from "../../../shared/lib/editor-marks.ts";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { CustomMarkForm, isToggle, useCustomMark } from "./custom-mark-form.tsx";
import { selectedCustomMark } from "./engine/mark-edits.ts";

interface MarkItemProps {
	editor: Editor;
	definition: MarkDefinition;
	/** 속성 창을 열 마크를 골랐다. */
	onPick: () => void;
	onDone: () => void;
}

function MarkItem({ editor, definition, onPick, onDone }: MarkItemProps) {
	const { icon, label, active, apply, remove } = useCustomMark(editor, definition);
	const toggle = () => {
		if (active) remove();
		else apply();
		onDone();
	};
	return (
		<PopoverItem selected={active} aria-pressed={active} onClick={isToggle(definition) ? toggle : onPick}>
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
	const [open, setOpen] = useState(false);
	const [picked, setPicked] = useState<MarkDefinition | null>(null);
	const active = useEditorState({
		editor,
		selector: () => definitions.some(({ type }) => selectedCustomMark(editor.state, type).active),
	});
	const change = (next: boolean) => {
		setOpen(next);
		if (next) setPicked(null);
		else editor.commands.focus();
	};
	const done = () => setOpen(false);
	return (
		<FloatingBarButton
			label={more}
			pressed={active}
			trigger={(button) => (
				<Popover
					trigger={button}
					title={picked ? markLook(editorMarks, picked.type).label : undefined}
					label={more}
					size={picked ? "md" : "sm"}
					open={open}
					onOpenChange={change}
					restoreFocus={false}
					initialFocus="popup"
				>
					{picked ? (
						<CustomMarkForm editor={editor} definition={picked} onDone={done} takeFocus />
					) : (
						<div className="flex w-54 flex-col gap-0.5">
							{definitions.map((each) => (
								<MarkItem
									key={each.type}
									editor={editor}
									definition={each}
									onPick={() => setPicked(each)}
									onDone={done}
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
