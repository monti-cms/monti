import { isHistoryTransaction } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { ReplaceStep, type Step } from "@tiptap/pm/transform";
import { Extension } from "@tiptap/react";
import type { EditorCodeBlockConfig } from "../../../../shared/lib/editor-code-block.ts";
import { fitsCode, type MarkRegistry, NO_CUSTOM_MARKS } from "../../model/mark-registry.ts";
import { mergeExtraAttrs } from "../../model/tiptap-json.ts";
import { changeCodeAttrs } from "./code-child.ts";
import { settleFirstMarks } from "./code-first-mark.ts";
import { SKIP_CODE_TRACK, writeCodeAttrs } from "./code-rewrite.ts";

// 코드 블록의 글자가 바뀌면 줄 효과와 규칙이 따라 움직이게, 바뀐 자리를 `codeEditor.onTextEdit`에 알리고 돌려받은 속성을 적는다.

type OnTextEdit = NonNullable<EditorCodeBlockConfig["onTextEdit"]>;

type Attrs = Readonly<Record<string, unknown>>;

/** 코드 블록 노드의 속성을 저장하는 모양으로. */
export function codeAttrsOf({ attrs }: ProseMirrorNode): Attrs {
	const { language, extraAttrs } = attrs;
	return mergeExtraAttrs(typeof language === "string" && language ? { language } : {}, extraAttrs) ?? {};
}

/** 고칠 코드 블록의 자리와 바꿀 속성. */
interface Pending {
	pos: number;
	patch: Attrs;
}

/** 이 단계가 코드 블록 하나 안의 글자만 바꿨으면 그 블록과 바뀐 자리. */
function textEditOf(step: Step, doc: ProseMirrorNode) {
	if (!(step instanceof ReplaceStep)) return null;
	const $from = doc.resolve(step.from);
	const $to = doc.resolve(step.to);
	const node = $from.parent;
	const { content } = step.slice;
	if (node.type.name !== "codeBlock" || !$from.sameParent($to)) return null;
	if (content.content.some((each) => !each.isText)) return null;
	const { parentOffset: from } = $from;
	const { parentOffset: to } = $to;
	const before = node.textContent;
	const inserted = content.textBetween(0, content.size);
	return before.slice(from, to) === inserted ? null : { pos: $from.before(), node, before, from, to, inserted };
}

/** 사이트의 함수가 돌려준 속성. 오류를 던졌거나 저장할 수 없으면 바꿀 것이 없는 것으로 본다. */
function answered(onTextEdit: OnTextEdit, edit: Parameters<OnTextEdit>[0], node: ProseMirrorNode): Attrs {
	try {
		const patch = onTextEdit(edit);
		if (!patch || !changeCodeAttrs(node.attrs, patch)) return {};
		// 여기서 한 번에 읽어 둔다. 적는 중에 읽다가 오류가 나면 반만 적힌다.
		return structuredClone(patch);
	} catch {
		return {};
	}
}

/** 단계마다 바뀐 글자를 차례로 알리고, 앞 단계가 바꾼 속성을 다음 단계에 이어 준다. */
function collect(transactions: readonly Transaction[], onTextEdit: OnTextEdit): readonly Pending[] {
	let pending: readonly Pending[] = [];
	for (const tr of transactions) {
		tr.steps.forEach((step, index) => {
			const edit = tr.getMeta(SKIP_CODE_TRACK) ? null : textEditOf(step, tr.docs[index] as ProseMirrorNode);
			if (edit) {
				const { pos, node, ...change } = edit;
				const earlier = pending.find((each) => each.pos === pos)?.patch;
				const attrs = { ...codeAttrsOf(node), ...earlier };
				const patch = { ...earlier, ...answered(onTextEdit, { ...change, attrs }, node) };
				pending = [...pending.filter((each) => each.pos !== pos), { pos, patch }];
			}
			pending = pending.flatMap((each) => {
				const { pos, deleted } = step.getMap().mapResult(each.pos);
				return deleted ? [] : [{ ...each, pos }];
			});
		});
	}
	return pending;
}

/** 모아 둔 속성을 적는다. 적지 못하면 글자만 바뀐 채로 둔다. */
function writePatch(tr: Transaction, { pos, patch }: Pending): void {
	try {
		const node = tr.doc.nodeAt(pos);
		const attrs = node?.type.name === "codeBlock" ? changeCodeAttrs(node.attrs, patch) : null;
		if (attrs) writeCodeAttrs(tr, pos, attrs);
	} catch {}
}

/** 끌어 놓거나 붙여넣은 코드에 딸려 온, 코드에 걸 수 없는 원형 보존 마크(추가 속성이 있는 링크)를 뺀다. */
function dropForeignMarks(tr: Transaction, marks: MarkRegistry): void {
	const raw = tr.doc.type.schema.marks.montiRawMark;
	tr.doc.descendants((node, pos) => {
		if (node.type.name !== "codeBlock") return !node.isTextblock;
		node.forEach((text, offset) => {
			for (const mark of text.marks.filter(({ type, attrs }) => type === raw && !fitsCode(marks, attrs.raw?.type))) {
				tr.removeMark(pos + 1 + offset, pos + 1 + offset + text.nodeSize, mark);
			}
		});
		return false;
	});
}

interface TrackingOptions {
	latestMarks: () => MarkRegistry;
	/** 지금 쓸 `codeEditor`. 읽기 전용이거나 사이트가 주지 않았으면 없다. */
	latestCodeEditor: () => EditorCodeBlockConfig | undefined;
}

function follow(transactions: readonly Transaction[], newState: EditorState, options: TrackingOptions) {
	const marks = options.latestMarks();
	if (!transactions.some((tr) => tr.docChanged) || transactions.some(isHistoryTransaction)) return null;
	const { tr } = newState;
	const { onTextEdit, onFirstMark } = options.latestCodeEditor() ?? {};
	for (const pending of onTextEdit ? collect(transactions, onTextEdit) : []) writePatch(tr, pending);
	dropForeignMarks(tr, marks);
	if (onFirstMark) settleFirstMarks(tr, transactions, onFirstMark, marks);
	return tr.docChanged ? tr.setMeta(SKIP_CODE_TRACK, true) : null;
}

/** 코드 블록의 글자와 속성을 함께 움직인다. 글자의 변경에 이어 붙는 트랜잭션이라 되돌리기 한 번에 함께 돌아온다. */
export const CodeTracking = Extension.create<TrackingOptions>({
	name: "montiCodeTracking",
	addOptions() {
		return { latestMarks: () => NO_CUSTOM_MARKS, latestCodeEditor: () => undefined };
	},
	addProseMirrorPlugins() {
		return [
			new Plugin({
				key: new PluginKey("montiCodeTracking"),
				appendTransaction: (transactions, _old, newState) => follow(transactions, newState, this.options),
			}),
		];
	},
});
