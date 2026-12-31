import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import type { CodeDecoration } from "../../../../shared/lib/editor-code-block.ts";

// 코드 글자 위에 덧그리는 장식(문법 색 · 글자 효과). 블록마다 통째로 갈고, 다음 것이 올 때까지 글자를 따라 옮긴다.

/** 장식이 있는 코드 블록의 글 자리. */
interface Painted {
	from: number;
	to: number;
}

interface PaintState {
	blocks: readonly Painted[];
	decorations: DecorationSet;
}

/** 코드 블록 하나의 장식을 바꾸라는 말. `pos`는 블록이 시작하는 자리다. */
interface Paint {
	pos: number;
	decorations: readonly CodeDecoration[];
}

const paintKey = new PluginKey<PaintState>("montiCodeDecorations");

const NOTHING: PaintState = { blocks: [], decorations: DecorationSet.empty };

/** `block`의 장식을 모두 뺀다. */
const cleared = (set: DecorationSet, { from, to }: Painted): DecorationSet => set.remove(set.find(from, to));

/** 바뀐 문서로 옮긴다. 지워졌거나 다른 종류가 된 블록의 장식은 함께 사라진다. */
function moved({ blocks, decorations }: PaintState, tr: Transaction): PaintState {
	let set = decorations.map(tr.mapping, tr.doc);
	const kept = blocks.flatMap(({ from, to }) => {
		const now = { from: tr.mapping.map(from, -1), to: tr.mapping.map(to, 1) };
		if (tr.doc.resolve(now.from).parent.type.name === "codeBlock") return [now];
		set = cleared(set, now);
		return [];
	});
	return { blocks: kept, decorations: set };
}

function painted({ blocks, decorations }: PaintState, doc: ProseMirrorNode, paint: Paint): PaintState {
	const node = doc.nodeAt(paint.pos);
	if (node?.type.name !== "codeBlock") return { blocks, decorations };
	const start = paint.pos + 1;
	const block = { from: start, to: start + node.content.size };
	const added = paint.decorations.map(({ from, to, attrs }) => Decoration.inline(start + from, start + to, attrs));
	const others = blocks.filter(({ from }) => from !== start);
	return {
		blocks: added.length > 0 ? [...others, block] : others,
		decorations: cleared(decorations, block).add(doc, added),
	};
}

/** 코드 블록의 장식을 통째로 바꾸는 트랜잭션. 바꿀 것이 없으면 `null`이다. */
export function paintCode(state: EditorState, paint: Paint): Transaction | null {
	const isBare = !paintKey.getState(state)?.blocks.some(({ from }) => from === paint.pos + 1);
	return isBare && paint.decorations.length === 0 ? null : state.tr.setMeta(paintKey, paint);
}

/** 코드 블록의 장식. */
export const CodeDecorations = Extension.create({
	name: "montiCodeDecorations",
	addProseMirrorPlugins() {
		return [
			new Plugin<PaintState>({
				key: paintKey,
				state: {
					init: () => NOTHING,
					apply(tr, was) {
						const now = tr.docChanged ? moved(was, tr) : was;
						const paint = tr.getMeta(paintKey) as Paint | undefined;
						return paint ? painted(now, tr.doc, paint) : now;
					},
				},
				props: { decorations: (state) => paintKey.getState(state)?.decorations },
			}),
		];
	},
});
