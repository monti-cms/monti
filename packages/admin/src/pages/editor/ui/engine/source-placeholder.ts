import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import type { BlockPlaceholder } from "../../model/translation-skeleton.ts";

// 아직 비어 있는 번역 블록에 원문 글을 흐리게 보인다. 글자는 문서에 들지 않는 위젯의 `::before`가 그려, 본문의 글은 비어 있고
// 여러 줄 원문이면 블록 높이가 그만큼 는다. 모양은 `editor.css`가 맡는다.

export type SourcePlaceholders = ReadonlyMap<string, BlockPlaceholder>;

interface PlaceholderState {
	placeholders: SourcePlaceholders;
	decorations: DecorationSet;
}

export const sourcePlaceholderKey = new PluginKey<PlaceholderState>("montiSourcePlaceholder");

function hintSpan(text: string): HTMLElement {
	const span = document.createElement("span");
	span.dataset.sourcePlaceholder = text;
	span.contentEditable = "false";
	return span;
}

/** 빈 글줄 `node`(자리 `pos`)에 원문 `text`를 보이는 표시. 글이 있거나 원문이 비었으면 없다. */
function hint(node: ProseMirrorNode, pos: number, text: string | undefined, key: string): Decoration[] {
	if (!text || node.content.size !== 0) return [];
	return [
		Decoration.node(pos, pos + node.nodeSize, { "data-source-placeholder": text }),
		Decoration.widget(pos + 1, () => hintSpan(text), { side: 1, key: `${key}:${text}`, ignoreSelection: true }),
	];
}

/** 표의 빈 칸마다 그 칸의 원문. */
function cellHints(table: ProseMirrorNode, pos: number, cells: string[][], id: string): Decoration[] {
	const found: Decoration[] = [];
	table.forEach((row, rowOffset, r) => {
		row.forEach((cell, cellOffset, c) => {
			found.push(...hint(cell, pos + 1 + rowOffset + 1 + cellOffset, cells[r]?.[c], `${id}:${r}:${c}`));
		});
	});
	return found;
}

function decorate(doc: ProseMirrorNode, placeholders: SourcePlaceholders): DecorationSet {
	if (placeholders.size === 0) return DecorationSet.empty;
	const found: Decoration[] = [];
	doc.descendants((node, pos) => {
		const id = node.attrs.blockId;
		const placeholder = typeof id === "string" ? placeholders.get(id) : undefined;
		if (!placeholder) return true;
		if (node.type.name === "table" && placeholder.cells) found.push(...cellHints(node, pos, placeholder.cells, id));
		else if (node.isTextblock) found.push(...hint(node, pos, placeholder.text, id));
		return false;
	});
	return DecorationSet.create(doc, found);
}

/** 번역 블록 `id`마다의 원문 자리 표시. 값은 `sourcePlaceholderKey`의 메타로 받는다. */
export const SourcePlaceholder = Extension.create({
	name: "montiSourcePlaceholder",
	addProseMirrorPlugins() {
		return [
			new Plugin<PlaceholderState>({
				key: sourcePlaceholderKey,
				state: {
					init: () => ({ placeholders: new Map(), decorations: DecorationSet.empty }),
					apply(tr, prev, _old, state) {
						const next = tr.getMeta(sourcePlaceholderKey) as SourcePlaceholders | undefined;
						if (next) return { placeholders: next, decorations: decorate(state.doc, next) };
						if (!tr.docChanged) return prev;
						return { placeholders: prev.placeholders, decorations: decorate(state.doc, prev.placeholders) };
					},
				},
				props: { decorations: (state) => sourcePlaceholderKey.getState(state)?.decorations },
			}),
		];
	},
});
