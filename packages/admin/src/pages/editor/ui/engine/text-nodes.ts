import type { AnyExtension } from "@tiptap/react";
import { Extension, InputRule, ReactNodeViewRenderer, textblockTypeInputRule } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { safeHref } from "../../model/editor-model.ts";
import { codeMarkNames, type MarkRegistry, proseMarkNames } from "../../model/mark-registry.ts";
import { alignAttrs, textAlignOf } from "../../model/text-align.ts";
import { insertBlock, isInlineOnly } from "./block-edits.ts";
import { CodeView, stopsCodeEvent } from "./code-view.tsx";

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
								const { blockId, extraAttrs, align } = parent.attrs;
								if (dispatch) tr.setNodeMarkup($from.before(), paragraph, { blockId, extraAttrs, align });
								return true;
							}),
					]),
			};
		},
	});

/** 코드 블록. 기본과 달리 코드에 걸 수 있는 마크를 담는다. */
const asCodeBlock = (codeBlock: AnyExtension, marks: MarkRegistry) =>
	codeBlock.extend({
		marks: codeMarkNames(marks),
		addNodeView: () => ReactNodeViewRenderer(CodeView, { stopEvent: stopsCodeEvent }),
	});

/** 구분선. 기본 입력 규칙은 표 칸과 각주 안에서도 구분선을 넣어 표를 쪼개므로, 블록을 넣을 수 있는 자리에서만 본문에 바로 넣는다. */
const asDivider = (divider: AnyExtension) =>
	divider.extend({
		addInputRules() {
			return [
				new InputRule({
					find: /^(?:---|—-|___\s|\*\*\*\s)$/,
					handler: ({ state: { doc, tr }, range: { from, to } }) => {
						if (isInlineOnly(doc.resolve(from))) return null;
						insertBlock(tr.delete(from, to), this.type.create());
					},
				}),
			];
		},
	});

/** 링크. 붙여넣은 주소의 앞뒤 공백을 빼고 받는다. */
const asLink = (link: AnyExtension) =>
	link.extend({
		addAttributes(this: { parent?: () => Record<string, object> }) {
			return {
				...this.parent?.(),
				href: { default: null, parseHTML: (element: HTMLElement) => safeHref(element.getAttribute("href")) },
			};
		},
	});

const OVERRIDES: Record<string, (extension: AnyExtension, marks: MarkRegistry) => AnyExtension> = {
	paragraph: (paragraph, marks) => paragraph.extend({ marks: proseMarkNames(marks) }),
	heading: (heading, marks) => asHeading(heading).extend({ marks: proseMarkNames(marks) }),
	codeBlock: asCodeBlock,
	horizontalRule: asDivider,
	link: asLink,
};

/** 문단 · 제목 · 인용의 정렬. 정하지 않았으면 `null`이다. */
const TextAlignment = Extension.create({
	name: "montiTextAlign",
	addGlobalAttributes() {
		return [
			{
				types: ["paragraph", "heading", "blockquote"],
				attributes: {
					align: {
						default: null,
						parseHTML: (element) => textAlignOf(element.getAttribute("data-align")),
						renderHTML: (attributes) => {
							const { align } = alignAttrs(attributes);
							return align ? { "data-align": align } : {};
						},
					},
				},
			},
		];
	},
});

/** 기본 글 블록과 서식. 제목 · 코드 블록 · 구분선 · 링크만 Monti 동작으로 바꾸고, 글과 코드마다 걸 수 있는 마크를 정하고, 정렬을 더한다. */
export const textKit = (marks: MarkRegistry) =>
	StarterKit.extend({
		addExtensions() {
			const extensions = (this.parent?.() ?? []).map((each) => OVERRIDES[each.name]?.(each, marks) ?? each);
			return [...extensions, TextAlignment];
		},
	});
