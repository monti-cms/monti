import { Anchored, FloatingBar, FloatingBarButton, FloatingBarSeparator, FloatingCard, Icon } from "@monti-cms/ui";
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
import { isMarkAvailable, markLook } from "../../../shared/lib/editor-marks.ts";
import { runIsolated } from "../../../shared/lib/run-isolated.ts";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { fitsCode, isProseMark, NO_CUSTOM_MARKS } from "../model/mark-registry.ts";
import { markView } from "./custom-mark.ts";
import { CustomMarkButtons } from "./custom-mark-buttons.tsx";
import { editBody, useBodyHost } from "./engine/body-host.tsx";
import { useBodySession } from "./engine/body-session.tsx";
import { textAnchor } from "./engine/floating-position.ts";
import { canInsertFootnote, insertFootnote } from "./engine/footnote-tree.ts";
import {
	clearFormat,
	customMarkOn,
	type FormatMark,
	hasFormat,
	linkSelected,
	selectedLink,
	selectedRanges,
} from "./engine/mark-edits.ts";
import { useFloatingEscape } from "./engine/use-dismiss.ts";
import { LinkForm } from "./link-form.tsx";
import { MarkEditCard } from "./mark-edit-card.tsx";
import { type EditSession, finishEdit, useEditSession } from "./use-edit-session.ts";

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

/** 코드 블록 안의 글자에 켜고 끄는 서식. */
const CODE_MARKS = MARKS.filter(({ mark }) => fitsCode(NO_CUSTOM_MARKS, mark));

/** 고치는 것이 링크임을 뜻하는 값. 맞춤 마크의 `type`은 내장 마크와 겹치지 않는다. */
const LINK = "link";

interface EditCardProps {
	editor: Editor;
	/** 고치는 것: `LINK`나 맞춤 마크의 `type`. */
	type: string;
	session: EditSession;
	onDone: () => void;
}

/** 서식 막대 자리에 서서 고른 글자의 링크나 맞춤 마크를 고치는 카드. */
function EditCard({ editor, type, session, onDone }: EditCardProps) {
	const m = useMessages().editor.toolbar;
	const { marks } = useBodyHost();
	const definition = marks.get(type);
	if (definition) return <MarkEditCard editor={editor} definition={definition} session={session} onDone={onDone} />;
	return (
		<FloatingCard label={m.link}>
			<LinkForm
				initial={selectedLink(editor.state).href}
				onApply={(href) =>
					finishEdit(session, () => editBody(editor, (tr) => linkSelected(editor.state, tr, href)), onDone)
				}
			/>
		</FloatingCard>
	);
}

/** 본문에서 글자를 선택했을 때 뜨는 인라인 서식 막대. 링크나 속성이 있는 마크를 고르면 그 자리에서 고치는 카드로 바뀐다. */
export function FormattingToolbar({ editor, onClose }: FormattingToolbarProps) {
	const m = useMessages().editor.toolbar;
	const { session, open, close } = useEditSession(editor);
	/** 고치는 것: `LINK`나 맞춤 마크의 `type`. */
	const [target, setTarget] = useState(LINK);
	const { marks } = useBodyHost();
	const site = useSiteBlocks();
	const { editorMarks } = site;
	const body = useBodySession();
	// 자동으로 고칠 수 없는 필수 속성이 있고 전용 `Editor`도 `onAction`도 없는 마크는 걸 수 없다. 이미 걸린 것은 본문에 그대로 남는다.
	const custom = [...marks.values()].filter(
		(each) =>
			isProseMark(each) && markView(editorMarks, each).form.canAdd && isMarkAvailable(editorMarks, each.type, site),
	);
	const active = useEditorState({
		editor,
		selector: ({ editor: now }) => ({
			from: now.state.selection.from,
			to: now.state.selection.to,
			marks: MARKS.map(({ mark }) => mark).filter((mark) => now.isActive(mark)),
			link: selectedLink(now.state).linked,
			formatted: hasFormat(now.state),
			canFootnote: canInsertFootnote(now.state),
			inCode: now.isActive("codeBlock"),
		}),
	});
	const edit = (type: string) => {
		setTarget(type);
		open();
	};
	/** 사이트가 단추에 준 일이 있으면 그것을 하고, 없으면 속성 카드를 연다. */
	const act = (type: string) => {
		const { onAction } = markLook(editorMarks, type);
		if (!onAction) return edit(type);
		const { selection, doc } = editor.state;
		const { attrs } = customMarkOn(doc, selectedRanges(selection), type);
		editor.commands.focus();
		runIsolated(() => onAction({ type, range: { from: selection.from, to: selection.to }, attrs, body, site }));
	};
	const finish = () => {
		close();
		editor.commands.focus();
	};
	useFloatingEscape(editor, () => {
		if (session) return finish();
		onClose();
		editor.commands.focus();
	});

	return (
		// 막대와 카드는 크기가 달라, 앞의 것이 섰던 자리를 물려받지 않게 따로 세운다.
		<Anchored
			key={session ? "edit" : "bar"}
			anchor={textAnchor(editor.view, active.from, active.to)}
			place="selection-above"
			within={editor.view.dom.parentElement}
		>
			{session ? (
				<EditCard editor={editor} type={target} session={session} onDone={finish} />
			) : (
				<FloatingBar label={m.label}>
					{(active.inCode ? CODE_MARKS : MARKS).map(({ mark, icon, instead }) => (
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
					{active.inCode ? null : (
						<>
							<FloatingBarSeparator />
							{active.canFootnote ? (
								<FloatingBarButton label={m.footnote} onClick={() => editBody(editor, insertFootnote)}>
									<Icon icon={Asterisk} />
								</FloatingBarButton>
							) : null}
							<FloatingBarButton label={m.link} pressed={active.link} onClick={() => edit(LINK)}>
								<Icon icon={Link2} />
							</FloatingBarButton>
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
									<CustomMarkButtons
										key={custom.map(({ type }) => type).join(" ")}
										editor={editor}
										definitions={custom}
										onEdit={act}
									/>
								</>
							) : null}
						</>
					)}
				</FloatingBar>
			)}
		</Anchored>
	);
}
