import type { AnyExtension } from "@tiptap/react";
import { ReactNodeViewRenderer, textblockTypeInputRule } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { CodeView } from "./code-view.tsx";

/** 제목. `#` 셋까지만 제목이 되고, 맨 앞에서 `Backspace`를 누르면 앞 블록과 합치지 않고 문단으로 돌아간다. */
const asHeading = (heading: AnyExtension) =>
	heading.extend({
		addInputRules() {
			return [
				textblockTypeInputRule({
					find: /^(#{1,3})\s$/,
					type: this.type,
					getAttributes: ([, marks = ""]) => ({ level: marks.length }),
				}),
			];
		},
		addKeyboardShortcuts() {
			return {
				...this.parent?.(),
				Backspace: () =>
					this.editor.commands.first(({ commands }) => [
						// 방금 `# `로 만든 제목이면 친 글자로 되돌린다.
						() => commands.undoInputRule(),
						() =>
							commands.command(({ tr, state, dispatch }) => {
								const { $from, empty } = tr.selection;
								const { parent } = $from;
								const { paragraph } = state.schema.nodes;
								if (!empty || $from.parentOffset > 0 || parent.type !== this.type || !paragraph) return false;
								const { blockId, extraAttrs } = parent.attrs;
								if (dispatch) tr.setNodeMarkup($from.before(), paragraph, { blockId, extraAttrs });
								return true;
							}),
					]),
			};
		},
	});

const asCodeBlock = (codeBlock: AnyExtension) =>
	codeBlock.extend({ addNodeView: () => ReactNodeViewRenderer(CodeView) });

const OVERRIDES: Record<string, (extension: AnyExtension) => AnyExtension> = {
	heading: asHeading,
	codeBlock: asCodeBlock,
};

/** 기본 글 블록과 서식. 제목과 코드 블록만 Monti 동작으로 바꾼다. */
export const TextKit = StarterKit.extend({
	addExtensions() {
		return (this.parent?.() ?? []).map((extension) => OVERRIDES[extension.name]?.(extension) ?? extension);
	},
});
