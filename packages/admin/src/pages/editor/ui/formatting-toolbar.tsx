import { Anchored, FloatingBar, FloatingBarButton, FloatingBarSeparator, Icon, Popover } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import {
	Asterisk,
	Bold,
	Code,
	Italic,
	Link2,
	type LucideIcon,
	RemoveFormatting,
	Strikethrough,
	Subscript,
	Superscript,
	Underline,
	Unlink,
} from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { markView } from "./custom-mark.ts";
import { CustomMarkButtons } from "./custom-mark-buttons.tsx";
import { editBody, useBodyHost } from "./engine/body-host.tsx";
import { textAnchor } from "./engine/floating-position.ts";
import { canInsertFootnote, insertFootnote } from "./engine/footnote-tree.ts";
import { clearFormat, type FormatMark, hasFormat, linkSelected, selectedLink } from "./engine/mark-edits.ts";
import { useFloatingEscape } from "./engine/use-dismiss.ts";
import { LinkForm } from "./link-form.tsx";

export interface FormattingToolbarProps {
	editor: Editor;
	onClose: () => void;
}

/** 켜고 끄는 서식. 위첨자와 아래첨자는 함께 쓰지 않으므로 하나를 켜면 다른 하나(`instead`)를 끈다. */
const MARKS: readonly { mark: FormatMark; icon: LucideIcon; instead?: FormatMark }[] = [
	{ mark: "bold", icon: Bold },
	{ mark: "italic", icon: Italic },
	{ mark: "underline", icon: Underline },
	{ mark: "strike", icon: Strikethrough },
	{ mark: "code", icon: Code },
	{ mark: "sup", icon: Superscript, instead: "sub" },
	{ mark: "sub", icon: Subscript, instead: "sup" },
];

/** 링크 주소 팝오버. 열린 동안에도 막대와 고른 글자는 그대로다. */
function LinkButton({ editor, open, onOpen }: { editor: Editor; open: boolean; onOpen: (open: boolean) => void }) {
	const m = useMessages().editor.toolbar;
	const { linked, href } = selectedLink(editor.state);
	const apply = (next: string) => {
		editBody(editor, (tr) => linkSelected(editor.state, tr, next));
		onOpen(false);
	};
	const change = (next: boolean) => {
		onOpen(next);
		// 팝오버가 닫히면 여는 버튼이 아니라 본문으로 초점을 돌려보내 이어 쓸 수 있게 한다.
		if (!next) editor.commands.focus();
	};
	return (
		<FloatingBarButton
			label={m.link}
			pressed={linked}
			trigger={(button) => (
				<Popover trigger={button} title={m.link} open={open} onOpenChange={change} restoreFocus={false}>
					<LinkForm initial={href} onApply={apply} />
				</Popover>
			)}
		>
			<Icon icon={Link2} />
		</FloatingBarButton>
	);
}

/** 본문에서 글자를 선택했을 때 뜨는 인라인 서식 막대. */
export function FormattingToolbar({ editor, onClose }: FormattingToolbarProps) {
	const m = useMessages().editor.toolbar;
	const [linkOpen, setLinkOpen] = useState(false);
	const { marks } = useBodyHost();
	const { editorMarks } = useSiteBlocks();
	// 자동으로 고칠 수 없는 필수 속성이 있고 전용 `Editor`도 없는 마크는 걸 수 없다. 이미 걸린 것은 본문에 그대로 남는다.
	const custom = [...marks.values()].filter((each) => markView(editorMarks, each).form.canAdd);
	const active = useEditorState({
		editor,
		selector: ({ editor: now }) => ({
			from: now.state.selection.from,
			to: now.state.selection.to,
			marks: MARKS.map(({ mark }) => mark).filter((mark) => now.isActive(mark)),
			link: selectedLink(now.state).linked,
			formatted: hasFormat(now.state),
			canFootnote: canInsertFootnote(now.state),
		}),
	});
	useFloatingEscape(editor, () => {
		onClose();
		editor.commands.focus();
	});

	return (
		<Anchored
			anchor={textAnchor(editor.view, active.from, active.to)}
			place="selection-above"
			within={editor.view.dom.parentElement}
		>
			<FloatingBar label={m.label}>
				{MARKS.map(({ mark, icon, instead }) => (
					<FloatingBarButton
						key={mark}
						label={m[mark]}
						pressed={active.marks.includes(mark)}
						onClick={() => {
							const chain = editor.chain().focus();
							(instead ? chain.unsetMark(instead) : chain).toggleMark(mark).run();
						}}
					>
						<Icon icon={icon} />
					</FloatingBarButton>
				))}
				<FloatingBarButton label={m.clear} disabled={!active.formatted} onClick={() => editBody(editor, clearFormat)}>
					<Icon icon={RemoveFormatting} />
				</FloatingBarButton>
				<FloatingBarSeparator />
				{active.canFootnote ? (
					<FloatingBarButton label={m.footnote} onClick={() => editBody(editor, insertFootnote)}>
						<Icon icon={Asterisk} />
					</FloatingBarButton>
				) : null}
				<LinkButton editor={editor} open={linkOpen} onOpen={setLinkOpen} />
				{active.link ? (
					<FloatingBarButton
						label={m.linkRemove}
						onClick={() => editBody(editor, (tr) => linkSelected(editor.state, tr, null))}
					>
						<Icon icon={Unlink} />
					</FloatingBarButton>
				) : null}
				{custom.length > 0 ? (
					<>
						<FloatingBarSeparator />
						<CustomMarkButtons key={custom.map(({ type }) => type).join(" ")} editor={editor} definitions={custom} />
					</>
				) : null}
			</FloatingBar>
		</Anchored>
	);
}
