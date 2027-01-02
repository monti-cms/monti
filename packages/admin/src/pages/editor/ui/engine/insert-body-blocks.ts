import { closeHistory } from "@tiptap/pm/history";
import { Fragment, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import type { Block } from "../../../../data/types.ts";
import type { SiteRegistry } from "../../model/block-registry.ts";
import { docToTiptap } from "../../model/doc-adapter.ts";
import { insertBodyFragment } from "./block-edits.ts";
import { blockIdsIn, newBlockId } from "./block-id.ts";
import { restoreFootnotes } from "./footnote-tree.ts";
import { NOT_TYPED } from "./use-slash-menu.ts";

// 플러그인(`api.insertBodyBlocks` · `/인박스` 등)이 건넨 블록들을 현재 커서 자리에 단일 되돌리기 단위로 넣는다.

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

/** 블록 묶음을 공용 삽입 위치에 되돌리기 한 번으로 넣는다. */
export function insertBodyBlocks(editor: Editor, registry: SiteRegistry, blocks: readonly Block[]): boolean {
	// 화면을 떠난 편집기는 조금 뒤에 정리되므로, 화면에서 빠졌는지도 함께 본다.
	if (editor.isDestroyed || !editor.view.dom.isConnected) return false;
	if (!editor.isEditable || blocks.length === 0) return false;
	const { bodyNodes, footnotes } = nodesOf(editor, registry, blocks);
	if (bodyNodes.length === 0 && footnotes.length === 0) return false;

	const tr = closeHistory(editor.state.tr);
	if (bodyNodes.length > 0 && !insertBodyFragment(tr, Fragment.from(bodyNodes), registry.blocks)) return false;
	if (footnotes.length > 0) restoreFootnotes(tr, footnotes);
	if (!tr.docChanged) return false;

	editor.view.dispatch(tr.setMeta(NOT_TYPED, true).scrollIntoView());
	editor.view.dispatch(closeHistory(editor.state.tr));
	editor.view.focus();
	return true;
}
