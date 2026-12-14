import Placeholder from "@tiptap/extension-placeholder";
import { Extension, Mark, mergeAttributes, Node } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { Block } from "../../../data/types.ts";
import { isSafeHref } from "../model/editor-model.ts";

const ID_BLOCKS = [
	"paragraph",
	"heading",
	"bulletList",
	"orderedList",
	"listItem",
	"blockquote",
	"codeBlock",
	"horizontalRule",
];

/** Monti `Block.id`를 TipTap 블록 노드 속성으로 보존한다. */
const BlockIdExtension = Extension.create({
	name: "montiBlockId",
	addGlobalAttributes() {
		return [
			{
				types: ID_BLOCKS,
				attributes: {
					blockId: {
						default: null,
						parseHTML: (element) => element.getAttribute("data-block-id"),
						renderHTML: (attributes) => (attributes.blockId ? { "data-block-id": String(attributes.blockId) } : {}),
					},
				},
			},
		];
	},
});

/** 슬라이스 1에서 직접 편집하지 않는 블록(`image`·`table`·`checklist`·`file`·`footnote`·커스텀)을 원형 그대로 보존한다. */
const MontiRawBlock = Node.create({
	name: "montiRawBlock",
	group: "block",
	atom: true,
	selectable: true,
	draggable: false,
	addAttributes() {
		return {
			blockId: { default: null },
			raw: { default: null },
		};
	},
	parseHTML() {
		return [{ tag: "div[data-monti-raw-block]" }];
	},
	renderHTML({ HTMLAttributes, node }) {
		const raw = node.attrs.raw as Block | null;
		const type = raw?.type ?? "block";
		const label =
			type === "image"
				? `[이미지] ${String(raw?.attrs?.alt ?? raw?.attrs?.caption ?? raw?.attrs?.mediaId ?? "")}`
				: type === "table"
					? "[표 블록]"
					: type === "footnote"
						? `[각주 ${raw?.id ?? ""}]`
						: type === "checklist"
							? "[체크리스트 블록]"
							: `[${type} 블록]`;
		return ["div", mergeAttributes(HTMLAttributes, { "data-monti-raw-block": type, contenteditable: "false" }), label];
	},
});

/** 문단 안의 `footnoteRef` 인라인 노드를 손실 없이 보존한다. */
const MontiFootnoteRef = Node.create({
	name: "montiFootnoteRef",
	group: "inline",
	inline: true,
	atom: true,
	addAttributes() {
		return { id: { default: "" } };
	},
	parseHTML() {
		return [{ tag: "span[data-monti-footnote-ref]" }];
	},
	renderHTML({ node }) {
		const id = String(node.attrs.id ?? "");
		return ["span", { "data-monti-footnote-ref": id, contenteditable: "false" }, `[${id}]`];
	},
});

/** 위첨자(`sup`) 마크를 손실 없이 보존한다. */
const MontiSup = Mark.create({
	name: "sup",
	parseHTML() {
		return [{ tag: "sup" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["sup", HTMLAttributes, 0];
	},
});

/** 아래첨자(`sub`) 마크를 손실 없이 보존한다. */
const MontiSub = Mark.create({
	name: "sub",
	parseHTML() {
		return [{ tag: "sub" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["sub", HTMLAttributes, 0];
	},
});

/** 슬라이스 1 TipTap 확장 구성을 만든다. */
export function createEditorExtensions(placeholder: string) {
	return [
		StarterKit.configure({
			heading: { levels: [1, 2, 3] },
			link: {
				openOnClick: false,
				autolink: false,
				validate: (url) => isSafeHref(url),
			},
		}),
		BlockIdExtension,
		MontiRawBlock,
		MontiFootnoteRef,
		MontiSup,
		MontiSub,
		Placeholder.configure({ placeholder }),
	];
}
