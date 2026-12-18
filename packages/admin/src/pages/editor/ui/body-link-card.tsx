import { Anchored, LinkCard } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { editBody } from "./engine/body-host.tsx";
import { textAnchor } from "./engine/floating-position.ts";
import { linkAround, linkText } from "./engine/mark-edits.ts";
import { useFloatingEscape } from "./engine/use-dismiss.ts";
import { LinkForm } from "./link-form.tsx";

export interface BodyLinkCardProps {
	editor: Editor;
	/** 링크가 걸린 글자의 자리. */
	pos: number;
	readOnly: boolean;
	onClose: () => void;
}

/** 본문 링크의 카드. 읽기 전용에는 열기와 복사만 있다. */
export function BodyLinkCard({ editor, pos, readOnly, onClose }: BodyLinkCardProps) {
	const m = useMessages().editor.linkCard;
	const [editing, setEditing] = useState(false);
	const link = useEditorState({ editor, selector: ({ editor: now }) => linkAround(now.state, pos) });
	useFloatingEscape(editor, () => {
		if (editing) setEditing(false);
		else onClose();
		if (!readOnly) editor.commands.focus();
	});
	if (!link) return null;
	const change = (href: string | null) => {
		editBody(editor, (tr) => linkText(tr, link, href));
		setEditing(false);
	};
	return (
		<Anchored
			anchor={textAnchor(editor.view, link.from, link.to)}
			place="below-start"
			within={editor.view.dom.parentElement}
		>
			{editing ? (
				<div data-monti-surface="popover" className="rounded-around-2 bg-popover p-2 shadow-float">
					<LinkForm initial={link.href} onApply={change} />
				</div>
			) : (
				<LinkCard
					href={link.href}
					readOnly={readOnly}
					labels={{ ...m, card: m.label }}
					onEdit={() => setEditing(true)}
					onUnlink={() => change(null)}
				/>
			)}
		</Anchored>
	);
}
