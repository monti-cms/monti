import { FootnoteItem, FootnoteList } from "@monti-cms/ui";
import { closeHistory } from "@tiptap/pm/history";
import { type Editor, NodeViewContent, NodeViewWrapper, type ReactNodeViewProps, useEditorState } from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { footnoteTree, removeFootnotes } from "./footnote-tree.ts";

/** 커서나 초점을 옮긴 곳이 보이게 부드럽게 스크롤한다. */
function reveal(element: Element | null | undefined): void {
	const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	element?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
}

/** 본문 표시에서 아래 각주로. 고칠 수 있으면 각주 끝에 커서를 두고, 읽기 전용이면 번호에 초점을 준다. */
export function goToFootnote(editor: Editor, id: string): void {
	const note = footnoteTree(editor.state.doc).notes.find((each) => each.id === id);
	if (!note) return;
	const element = editor.view.nodeDOM(note.pos);
	// 각주를 감싼 편집기 칸은 자리를 차지하지 않으므로 안의 줄로 스크롤한다.
	const item = element instanceof Element ? element.querySelector("[data-slot=footnote-item]") : null;
	if (editor.isEditable) {
		editor
			.chain()
			.setTextSelection(note.pos + note.node.nodeSize - 1)
			.focus(undefined, { scrollIntoView: false })
			.run();
	} else {
		item?.querySelector<HTMLElement>("[data-slot=footnote-number]")?.focus({ preventScroll: true });
	}
	reveal(item);
}

/** 아래 각주에서 본문의 첫 표시로. 고칠 수 있으면 표시 바로 뒤에 커서를 두고, 읽기 전용이면 표시에 초점을 준다. */
function goToReference(editor: Editor, id: string): void {
	const ref = footnoteTree(editor.state.doc).refs.find((each) => each.id === id && each.pos !== null);
	if (!ref || ref.pos === null) return;
	if (editor.isEditable) {
		editor
			.chain()
			.setTextSelection(ref.pos + 1)
			.focus()
			.run();
		return;
	}
	const element = editor.view.nodeDOM(ref.pos);
	if (element instanceof HTMLElement) element.focus();
}

/** 각주 자리. 감싼 칸들은 자리를 차지하지 않아 각주 사이 간격은 `FootnoteList`가 정한다. */
export function FootnoteSectionView() {
	const m = useMessages();
	return (
		<NodeViewWrapper>
			<FootnoteList label={m.editor.footnote.label}>
				<NodeViewContent className="ma-footnotes" />
			</FootnoteList>
		</NodeViewWrapper>
	);
}

/** 각주 하나: 본문 자리로 가는 번호 · 글 · 지우기. 아무도 가리키지 않는 각주는 번호가 없다. */
export function FootnoteView({ editor, node }: ReactNodeViewProps) {
	const m = useMessages();
	const id = String(node.attrs.blockId ?? "");
	const { number, readOnly } = useEditorState({
		editor,
		selector: ({ editor: now }) => ({
			number: footnoteTree(now.state.doc).numbers.numbers.get(id),
			readOnly: !now.isEditable,
		}),
	});
	const remove = () =>
		editor.commands.command(({ tr }) => {
			removeFootnotes(closeHistory(tr), new Set([id]));
			return true;
		});
	return (
		<NodeViewWrapper>
			<FootnoteItem
				number={number}
				blockId={id || undefined}
				readOnly={readOnly}
				numberLabel={number === undefined ? undefined : m.editor.footnote.toBody(number)}
				onNumberClick={() => goToReference(editor, id)}
				removeLabel={number === undefined ? m.editor.footnote.removeUnused : m.editor.footnote.remove(number)}
				onRemove={remove}
			>
				{number === undefined ? (
					<span contentEditable={false} className="block select-none text-ink-soft text-type-caption">
						{m.editor.footnote.unused}
					</span>
				) : null}
				<NodeViewContent />
			</FootnoteItem>
		</NodeViewWrapper>
	);
}
