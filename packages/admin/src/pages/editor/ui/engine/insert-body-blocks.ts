import { closeHistory } from "@tiptap/pm/history";
import { Fragment, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import type { Block } from "../../../../data/types.ts";
import type { SiteRegistry } from "../../model/block-registry.ts";
import { docToTiptap } from "../../model/doc-adapter.ts";
import { bodyEnd } from "./block-edits.ts";
import { blockIdsIn, newBlockId } from "./block-id.ts";
import { restoreFootnotes } from "./footnote-tree.ts";

// 플러그인(`api.insertBodyBlocks` · `/인박스` 등)이 건넨 블록들을 현재 커서 자리에 단일 되돌리기 단위로 넣는다.

const isBlank = (doc: ProseMirrorNode) =>
	doc.childCount === 1 && doc.firstChild?.type.name === "paragraph" && doc.firstChild.content.size === 0;

/** 블록 트리 전체의 `id`를 새 고유 ID로 매핑한다(각주 참조 치환용). */
function collectIdMap(blocks: readonly Block[], used: Set<string>, map: Map<string, string>): void {
	for (const block of blocks) {
		const id = newBlockId(used);
		used.add(id);
		map.set(block.id, id);
		if (block.children) collectIdMap(block.children, used, map);
	}
}

/** 기존 본문과 겹치지 않도록 모든 블록 `id`와 인라인 `footnoteRef.id`를 함께 치환한다. */
function withFreshIds(blocks: readonly Block[], map: ReadonlyMap<string, string>): Block[] {
	return blocks.map((block) => {
		const copy = structuredClone(block);
		const content = copy.content?.map((span) =>
			span.type === "footnoteRef" ? { ...span, id: map.get(span.id) ?? span.id } : span,
		);
		return {
			...copy,
			id: map.get(block.id) ?? block.id,
			...(content ? { content } : undefined),
			...(copy.children ? { children: withFreshIds(copy.children, map) } : undefined),
		};
	});
}

/** 본문 블록과 각주 블록을 스키마 노드로 풀어낸다. */
function nodesOf(editor: Editor, registry: SiteRegistry, blocks: readonly Block[]) {
	const used = blockIdsIn(editor.state.doc);
	const map = new Map<string, string>();
	collectIdMap(blocks, used, map);
	const json = docToTiptap({ blocks: withFreshIds(blocks, map) }, registry.blocks, registry.marks);
	const bodyNodes: ProseMirrorNode[] = [];
	const footnotes: ProseMirrorNode[] = [];
	for (const item of json.content ?? []) {
		if (item.type === "footnoteSection") {
			for (const note of item.content ?? []) footnotes.push(editor.state.schema.nodeFromJSON(note));
		} else {
			bodyNodes.push(editor.state.schema.nodeFromJSON(item));
		}
	}
	return { bodyNodes, footnotes };
}

/** 블록들을 현재 커서 자리(빈 문단이면 교체, 문단 중간이면 나누어 사이에 삽입)에 되돌리기 한 번으로 넣는다. */
export function insertBodyBlocks(editor: Editor, registry: SiteRegistry, blocks: readonly Block[]): boolean {
	if (editor.isDestroyed || !editor.isEditable || blocks.length === 0) return false;
	const { bodyNodes, footnotes } = nodesOf(editor, registry, blocks);
	if (bodyNodes.length === 0 && footnotes.length === 0) return false;

	const { state } = editor;
	const tr = closeHistory(state.tr);
	if (bodyNodes.length > 0) {
		const fragment = Fragment.from(bodyNodes);
		if (!tr.selection.empty) tr.deleteSelection();
		const { $from } = tr.selection;
		const inFootnote = $from.depth >= 1 && $from.node(1).type.name === "footnoteSection";
		if (isBlank(tr.doc)) {
			tr.replaceWith(0, tr.doc.firstChild?.nodeSize ?? 0, fragment);
			tr.setSelection(TextSelection.near(tr.doc.resolve(bodyEnd(tr.doc)), -1));
		} else if (
			!inFootnote &&
			$from.depth === 1 &&
			$from.parent.type.name === "paragraph" &&
			$from.parent.content.size === 0
		) {
			const from = $from.before(1);
			const to = $from.after(1);
			tr.replaceWith(from, to, fragment);
			tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(from + fragment.size, bodyEnd(tr.doc))), -1));
		} else if (!inFootnote && $from.depth === 1 && $from.parent.isTextblock) {
			if ($from.parentOffset === 0) {
				const at = $from.before(1);
				tr.insert(at, fragment);
				tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at + fragment.size, bodyEnd(tr.doc))), -1));
			} else if ($from.parentOffset === $from.parent.content.size) {
				const at = $from.after(1);
				tr.insert(at, fragment);
				tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at + fragment.size, bodyEnd(tr.doc))), -1));
			} else {
				const splitPos = $from.pos;
				tr.split(splitPos);
				const at = tr.doc.resolve(splitPos).after(1);
				tr.insert(at, fragment);
				tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at + fragment.size, bodyEnd(tr.doc))), -1));
			}
		} else {
			const at = !inFootnote && $from.depth >= 1 ? $from.after(1) : bodyEnd(tr.doc);
			tr.insert(at, fragment);
			tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at + fragment.size, bodyEnd(tr.doc))), -1));
		}
	}
	if (footnotes.length > 0) restoreFootnotes(tr, footnotes);
	if (!tr.docChanged) return false;

	editor.view.dispatch(tr.scrollIntoView());
	editor.view.dispatch(closeHistory(editor.state.tr));
	editor.view.focus();
	return true;
}
