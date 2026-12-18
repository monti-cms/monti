import { isHistoryTransaction } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { type Editor, mergeAttributes, Node, ReactNodeViewRenderer } from "@tiptap/react";
import { cellKeys } from "./cell-keys.ts";
import { footnoteTree, removeFootnotes, restoreFootnotes, sortFootnotes } from "./footnote-tree.ts";
import { FootnoteSectionView, FootnoteView, goToFootnote } from "./footnote-view.tsx";

/** 본문 표시마다 지금 번호와 읽을 이름을 붙인다. 없는 각주를 가리키는 표시는 번호 대신 `?`다. */
function badgeDecorations(doc: ProseMirrorNode, nameOf: (number: number) => string, unknown: string): DecorationSet {
	const { refs, numbers } = footnoteTree(doc);
	return DecorationSet.create(
		doc,
		refs.flatMap(({ id, pos }) => {
			if (pos === null) return [];
			const number = numbers.numbers.get(id);
			return Decoration.node(pos, pos + 1, {
				"data-number": number === undefined ? "?" : String(number),
				"aria-label": number === undefined ? unknown : nameOf(number),
			});
		}),
	);
}

/** 편집기를 연 뒤로 지운 각주. id로 찾는다. */
type RemovedNotes = ReadonlyMap<string, ProseMirrorNode>;

function rememberRemoved(was: RemovedNotes, before: ProseMirrorNode, after: ProseMirrorNode): RemovedNotes {
	const left = new Set(footnoteTree(after).notes.map(({ id }) => id));
	const gone = footnoteTree(before).notes.filter(({ id }) => !left.has(id));
	return gone.length > 0 ? new Map([...was, ...gone.map(({ id, node }) => [id, node] as const)]) : was;
}

/**
 * 각주와 본문 표시를 함께 지운다: 마지막 표시를 지우면 각주도, 각주를 지우면 표시도 사라진다. 편집에 이어 붙는 변경이라 되돌리기
 * 한 번으로 둘 다 돌아온다. 처음부터 아무도 가리키지 않던 각주는 그대로 둔다. 잘라 낸 문단을 다시 붙이면 함께 지웠던 각주를 되살린다.
 */
function keepPaired(
	transactions: readonly Transaction[],
	oldState: EditorState,
	newState: EditorState,
	removed: RemovedNotes,
) {
	if (!transactions.some((tr) => tr.docChanged) || transactions.some(isHistoryTransaction)) return null;
	const was = footnoteTree(oldState.doc);
	const now = footnoteTree(newState.doc);
	const refIds = new Set(now.refs.map((ref) => ref.id));
	const noteIds = new Set(now.notes.map((note) => note.id));
	const orphans = was.refs.filter(({ id }) => noteIds.has(id) && !refIds.has(id));
	const vanished = was.notes.filter(({ id }) => refIds.has(id) && !noteIds.has(id));
	const before = new Set(was.refs.map((ref) => ref.id));
	const pasted = [...refIds].filter((id) => !before.has(id) && !noteIds.has(id));
	const tr = newState.tr;
	restoreFootnotes(
		tr,
		pasted.flatMap((id) => removed.get(id) ?? []),
	);
	removeFootnotes(tr, new Set([...orphans, ...vanished].map(({ id }) => id)));
	sortFootnotes(tr);
	return tr.docChanged ? tr : null;
}

interface FootnoteRefOptions {
	/** 번호가 있는 본문 표시의 이름(`각주 1`). */
	nameOf: (number: number) => string;
	/** 없는 각주를 가리키는 본문 표시의 이름. */
	unknown: string;
}

/** 문단 안의 각주 표시(`footnoteRef`). 누르면 아래 각주로 간다. */
export const MontiFootnoteRef = Node.create<FootnoteRefOptions>({
	name: "montiFootnoteRef",
	group: "inline",
	inline: true,
	atom: true,
	addOptions() {
		return { nameOf: String, unknown: "" };
	},
	addAttributes() {
		return {
			id: {
				default: "",
				parseHTML: (element) => element.getAttribute("data-monti-footnote-ref") ?? "",
				renderHTML: (attributes) => ({ "data-monti-footnote-ref": String(attributes.id ?? "") }),
			},
		};
	},
	parseHTML() {
		return [{ tag: "[data-monti-footnote-ref]", priority: 100 }];
	},
	renderHTML({ HTMLAttributes, node }) {
		return ["a", mergeAttributes(HTMLAttributes, { href: `#${node.attrs.id}`, contenteditable: "false" })];
	},
	addProseMirrorPlugins() {
		const editor = this.editor as Editor;
		const decorate = (doc: ProseMirrorNode) => badgeDecorations(doc, this.options.nameOf, this.options.unknown);
		const key = new PluginKey<{ badges: DecorationSet; removed: RemovedNotes }>("montiFootnotes");
		return [
			new Plugin({
				key,
				state: {
					init: (_config, state) => ({ badges: decorate(state.doc), removed: new Map() as RemovedNotes }),
					apply: (tr, was) =>
						tr.docChanged
							? { badges: decorate(tr.doc), removed: rememberRemoved(was.removed, tr.before, tr.doc) }
							: was,
				},
				appendTransaction: (transactions, oldState, newState) =>
					keepPaired(transactions, oldState, newState, key.getState(newState)?.removed ?? new Map()),
				props: {
					decorations: (state) => key.getState(state)?.badges,
					handleDOMEvents: {
						// 누르는 순간 편집기가 번호를 통째로 고르지 않게 한다. 커서는 떼었을 때 각주로 바로 간다.
						mousedown: (_view, event) => {
							const badge = event.target instanceof Element && event.target.closest("[data-monti-footnote-ref]");
							if (!badge || event.button !== 0) return false;
							event.preventDefault();
							return true;
						},
						click: (_view, event) => {
							const badge = event.target instanceof Element && event.target.closest("[data-monti-footnote-ref]");
							if (!badge) return false;
							event.preventDefault();
							goToFootnote(editor, badge.getAttribute("data-monti-footnote-ref") ?? "");
							return true;
						},
					},
				},
			}),
		];
	},
});

/** 본문 맨 아래에 각주가 모이는 자리. */
export const FootnoteSection = Node.create({
	name: "footnoteSection",
	content: "footnote+",
	isolating: true,
	selectable: false,
	parseHTML() {
		return [{ tag: "section[data-monti-footnotes]" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["section", mergeAttributes(HTMLAttributes, { "data-monti-footnotes": "" }), 0];
	},
	addNodeView() {
		return ReactNodeViewRenderer(FootnoteSectionView);
	},
	addKeyboardShortcuts() {
		return {
			// 본문 끝에서 지우면 각주를 끌어올리지 않고 멈춘다.
			Delete: ({ editor }) => {
				const { empty, $from } = editor.state.selection;
				if (!empty || $from.depth === 0 || $from.parentOffset !== $from.parent.content.size) return false;
				const after = $from.doc.childCount > $from.index(0) + 1 ? $from.doc.child($from.index(0) + 1) : null;
				return after?.type.name === this.name && $from.pos + $from.depth === $from.after(1);
			},
		};
	},
});

/** 각주 하나. `origin`은 불러온 각주가 원래 있던 자리다(`model/footnotes.ts`). */
export const Footnote = Node.create({
	name: "footnote",
	content: "(text | hardBreak)*",
	isolating: true,
	selectable: false,
	priority: 200,
	addAttributes() {
		return { origin: { default: null, rendered: false } };
	},
	parseHTML() {
		return [{ tag: "div[data-monti-footnote]" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["div", mergeAttributes(HTMLAttributes, { "data-monti-footnote": "" }), 0];
	},
	addNodeView() {
		return ReactNodeViewRenderer(FootnoteView);
	},
	addKeyboardShortcuts() {
		return cellKeys("footnote");
	},
});
