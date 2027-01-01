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
import { NOT_TYPED } from "./use-slash-menu.ts";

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

/** 인라인 목록(`content`)과 표 셀 배열(`attrs.rows`) 안의 모든 `footnoteRef.id`를 새 ID로 바꾼다. */
function remapFootnotes(value: unknown, map: ReadonlyMap<string, string>): unknown {
	if (Array.isArray(value)) return value.map((inner) => remapFootnotes(inner, map));
	const { type, id } = Object(value);
	return type === "footnoteRef" ? { ...Object(value), id: map.get(id) ?? id } : value;
}

/** 기존 본문과 겹치지 않도록 모든 블록 `id`와 인라인·표 셀 `footnoteRef.id`를 함께 치환한다. */
function withFreshIds(blocks: readonly Block[], map: ReadonlyMap<string, string>): Block[] {
	return blocks.map((block) => {
		const copy = structuredClone(block);
		const attrs =
			copy.attrs && "rows" in copy.attrs ? { ...copy.attrs, rows: remapFootnotes(copy.attrs.rows, map) } : copy.attrs;
		const content = copy.content ? (remapFootnotes(copy.content, map) as Block["content"]) : undefined;
		return {
			...copy,
			id: map.get(block.id) ?? block.id,
			...(attrs ? { attrs } : undefined),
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

/** 삽입 끝 자리 근처에 커서를 놓는다. */
function placeCaret(tr: Editor["state"]["tr"], pos: number) {
	tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, bodyEnd(tr.doc))), -1));
}

/** 커서가 놓인 블록(중첩 인용문·목록 포함)이나 가장 가까운 허용 조상에 `fragment`를 넣는다. */
function insertFragmentAtSelection(tr: Editor["state"]["tr"], fragment: Fragment): boolean {
	if (!tr.selection.empty) tr.deleteSelection();
	const { $from } = tr.selection;
	const inFootnote = $from.depth >= 1 && $from.node(1).type.name === "footnoteSection";
	if (isBlank(tr.doc)) {
		tr.replaceWith(0, tr.doc.firstChild?.nodeSize ?? 0, fragment);
		placeCaret(tr, bodyEnd(tr.doc));
		return true;
	}
	if (!inFootnote && $from.depth >= 1 && $from.parent.isTextblock) {
		const depth = $from.depth;
		const container = $from.node(depth - 1);
		const idx = $from.index(depth - 1);
		const emptyParagraph = $from.parent.type.name === "paragraph" && $from.parent.content.size === 0;
		if (emptyParagraph && container.canReplace(idx, idx + 1, fragment)) {
			const from = $from.before(depth);
			tr.replaceWith(from, $from.after(depth), fragment);
			placeCaret(tr, from + fragment.size);
			return true;
		}
		if (!emptyParagraph && $from.parentOffset === 0 && container.canReplace(idx, idx, fragment)) {
			const at = $from.before(depth);
			tr.insert(at, fragment);
			placeCaret(tr, at + fragment.size);
			return true;
		}
		if (
			!emptyParagraph &&
			$from.parentOffset === $from.parent.content.size &&
			container.canReplace(idx + 1, idx + 1, fragment)
		) {
			const at = $from.after(depth);
			tr.insert(at, fragment);
			placeCaret(tr, at + fragment.size);
			return true;
		}
		if (
			!emptyParagraph &&
			$from.parentOffset > 0 &&
			$from.parentOffset < $from.parent.content.size &&
			container.canReplace(idx + 1, idx + 1, fragment)
		) {
			const splitPos = $from.pos;
			tr.split(splitPos);
			const at = tr.doc.resolve(splitPos).after(depth);
			tr.insert(at, fragment);
			placeCaret(tr, at + fragment.size);
			return true;
		}
	}
	if (!inFootnote) {
		for (let depth = $from.depth; depth >= 1; depth -= 1) {
			const container = $from.node(depth - 1);
			const afterIdx = $from.indexAfter(depth - 1);
			if (container.canReplace(afterIdx, afterIdx, fragment)) {
				const at = $from.after(depth);
				tr.insert(at, fragment);
				placeCaret(tr, at + fragment.size);
				return true;
			}
		}
	}
	const end = bodyEnd(tr.doc);
	const endIdx = tr.doc.resolve(end).index(0);
	if (!tr.doc.canReplace(endIdx, endIdx, fragment)) return false;
	tr.insert(end, fragment);
	placeCaret(tr, end + fragment.size);
	return true;
}

/** 블록들을 현재 커서 자리(빈 문단이면 교체, 문단·인용문 중간이면 나누어 사이에 삽입)에 되돌리기 한 번으로 넣는다. */
export function insertBodyBlocks(editor: Editor, registry: SiteRegistry, blocks: readonly Block[]): boolean {
	// 화면을 떠난 편집기는 조금 뒤에 정리되므로, 화면에서 빠졌는지도 함께 본다.
	if (editor.isDestroyed || !editor.view.dom.isConnected) return false;
	if (!editor.isEditable || blocks.length === 0) return false;
	const { bodyNodes, footnotes } = nodesOf(editor, registry, blocks);
	if (bodyNodes.length === 0 && footnotes.length === 0) return false;

	const tr = closeHistory(editor.state.tr);
	if (bodyNodes.length > 0 && !insertFragmentAtSelection(tr, Fragment.from(bodyNodes))) return false;
	if (footnotes.length > 0) restoreFootnotes(tr, footnotes);
	if (!tr.docChanged) return false;

	editor.view.dispatch(tr.setMeta(NOT_TYPED, true).scrollIntoView());
	editor.view.dispatch(closeHistory(editor.state.tr));
	editor.view.focus();
	return true;
}
