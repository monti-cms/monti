import { Anchored, FloatingCard, LinkCard } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { editBody } from "./engine/body-host.tsx";
import { textAnchor } from "./engine/floating-position.ts";
import { linkAround, linkText } from "./engine/mark-edits.ts";
import { useFloatingEscape } from "./engine/use-dismiss.ts";
import { LinkForm } from "./link-form.tsx";
import { finishEdit, useEditSession } from "./use-edit-session.ts";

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
	const { session, open, close } = useEditSession(editor);
	const link = useEditorState({ editor, selector: ({ editor: now }) => linkAround(now.state, pos) });
	useFloatingEscape(editor, () => {
		if (session) close();
		else onClose();
		if (!readOnly) editor.commands.focus();
	});
	if (!link) return null;
	const change = (href: string | null) => editBody(editor, (tr) => linkText(tr, link, href));
	return (
		<Anchored
			key={session ? "edit" : "card"}
			anchor={textAnchor(editor.view, link.from, link.to)}
			place="below-start"
			within={editor.view.dom.parentElement}
		>
			{session ? (
				<FloatingCard label={m.label}>
					<LinkForm initial={link.href} onApply={(href) => finishEdit(session, () => change(href), close)} />
				</FloatingCard>
			) : (
				<LinkCard
					href={link.href}
					readOnly={readOnly}
					labels={{ ...m, card: m.label }}
					onEdit={open}
					onUnlink={() => change(null)}
				/>
			)}
		</Anchored>
	);
}
