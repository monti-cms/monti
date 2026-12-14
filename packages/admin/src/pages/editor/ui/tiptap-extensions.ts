import Placeholder from "@tiptap/extension-placeholder";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Extension, Mark, mergeAttributes, Node } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { Block } from "../../../data/types.ts";
import { isSafeRawMark } from "../model/doc-adapter.ts";
import { isSafeHref } from "../model/editor-model.ts";

const ID_BLOCKS = new Set([
	"paragraph",
	"heading",
	"bulletList",
	"orderedList",
	"listItem",
	"blockquote",
	"codeBlock",
	"horizontalRule",
]);

function parseJsonAttr(raw: string | null): unknown {
	if (!raw) return null;
	try {
		return JSON.parse(raw);
	} catch {
		return null;
	}
}

/** Monti `Block.id`와 추가 `attrs`를 보존하고, 새로 생기거나 붙여넣어 중복된 블록에 고유 id를 부여한다. */
const BlockIdExtension = Extension.create({
	name: "montiBlockId",
	addGlobalAttributes() {
		return [
			{
				types: [...ID_BLOCKS],
				attributes: {
					blockId: {
						default: null,
						keepOnSplit: false,
						parseHTML: (element) => element.getAttribute("data-block-id"),
						renderHTML: (attributes) => (attributes.blockId ? { "data-block-id": String(attributes.blockId) } : {}),
					},
					extraAttrs: {
						default: null,
						keepOnSplit: false,
						parseHTML: (element) => parseJsonAttr(element.getAttribute("data-extra-attrs")),
						renderHTML: (attributes) =>
							attributes.extraAttrs ? { "data-extra-attrs": JSON.stringify(attributes.extraAttrs) } : {},
					},
				},
			},
		];
	},
	addProseMirrorPlugins() {
		return [
			new Plugin({
				key: new PluginKey("montiUniqueBlockId"),
				appendTransaction(transactions, oldState, newState) {
					if (!transactions.some((tr) => tr.docChanged)) return null;
					const reserved = new Set<string>();
					newState.doc.descendants((node) => {
						const id = node.attrs.blockId;
						if (typeof id === "string" && id !== "") reserved.add(id);
					});
					const seen = new Set<string>();
					const preservedPositions = new Set<number>();
					oldState.doc.descendants((oldNode, oldPos) => {
						if (!ID_BLOCKS.has(oldNode.type.name)) return;
						const oldId = oldNode.attrs.blockId;
						if (typeof oldId !== "string" || oldId === "" || seen.has(oldId)) return;
						let mapped = oldPos;
						for (const tr of transactions) {
							const res = tr.mapping.mapResult(mapped);
							if (res.deleted) return;
							mapped = res.pos;
						}
						const cur = newState.doc.nodeAt(mapped);
						if (cur && cur.type.name === oldNode.type.name && cur.attrs.blockId === oldId) {
							seen.add(oldId);
							preservedPositions.add(mapped);
						}
					});
					let tr = newState.tr;
					let modified = false;
					newState.doc.descendants((node, pos) => {
						if (!ID_BLOCKS.has(node.type.name) || preservedPositions.has(pos)) return;
						const id = node.attrs.blockId;
						if (typeof id === "string" && id !== "" && !seen.has(id)) {
							seen.add(id);
							return;
						}
						let nextId = crypto.randomUUID().slice(0, 8);
						while (reserved.has(nextId) || seen.has(nextId)) nextId = crypto.randomUUID().slice(0, 8);
						seen.add(nextId);
						reserved.add(nextId);
						tr = tr.setNodeMarkup(pos, undefined, { ...node.attrs, blockId: nextId });
						modified = true;
					});
					return modified ? tr.setMeta("addToHistory", false) : null;
				},
			}),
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
			blockId: {
				default: null,
				parseHTML: (element) => element.getAttribute("data-block-id"),
				renderHTML: (attributes) => (attributes.blockId ? { "data-block-id": String(attributes.blockId) } : {}),
			},
			raw: {
				default: null,
				parseHTML: (element) => parseJsonAttr(element.getAttribute("data-monti-raw")),
				renderHTML: (attributes) => (attributes.raw ? { "data-monti-raw": JSON.stringify(attributes.raw) } : {}),
			},
		};
	},
	parseHTML() {
		return [{ tag: "div[data-monti-raw-block]" }];
	},
	renderHTML({ HTMLAttributes, node }) {
		const raw = node.attrs.raw as Block | null;
		const type = raw?.type ?? "block";
		const detail =
			type === "image"
				? String(raw?.attrs?.alt ?? raw?.attrs?.caption ?? raw?.attrs?.mediaId ?? "")
				: type === "footnote"
					? String(raw?.id ?? "")
					: "";
		const label = detail ? `[${type}] ${detail}` : `[${type}]`;
		return ["div", mergeAttributes(HTMLAttributes, { "data-monti-raw-block": type, contenteditable: "false" }), label];
	},
});

/** 문단 안의 `footnoteRef` 인라인 노드를 복사·붙여넣기까지 손실 없이 보존한다. */
const MontiFootnoteRef = Node.create({
	name: "montiFootnoteRef",
	group: "inline",
	inline: true,
	atom: true,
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
		return [{ tag: "span[data-monti-footnote-ref]" }];
	},
	renderHTML({ HTMLAttributes, node }) {
		const id = String(node.attrs.id ?? "");
		return ["span", mergeAttributes(HTMLAttributes, { contenteditable: "false" }), `[${id}]`];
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

/** 인라인 코드(`code`) 마크. 굵게·링크·맞춤 마크와 공존할 수 있게 `excludes`를 비워 둔다. */
const MontiCode = Mark.create({
	name: "code",
	excludes: "",
	code: true,
	parseHTML() {
		return [{ tag: "code" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["code", mergeAttributes(HTMLAttributes), 0];
	},
	addCommands() {
		return {
			setCode:
				() =>
				({ commands }) =>
					commands.setMark(this.name),
			toggleCode:
				() =>
				({ commands }) =>
					commands.toggleMark(this.name),
			unsetCode:
				() =>
				({ commands }) =>
					commands.unsetMark(this.name),
		};
	},
	addKeyboardShortcuts() {
		return { "Mod-e": () => this.editor.commands.toggleCode() };
	},
});

/** 사이트 맞춤 마크나 추가 속성을 가진 링크를 손실 없이 원형 보존한다. 여러 raw 마크가 함께 붙을 수 있게 `excludes: ""`를 둔다. */
const MontiRawMark = Mark.create({
	name: "montiRawMark",
	excludes: "",
	addAttributes() {
		return {
			raw: {
				default: null,
				parseHTML: (element) => {
					const parsed = parseJsonAttr(element.getAttribute("data-monti-raw-mark"));
					return isSafeRawMark(parsed) ? parsed : null;
				},
				renderHTML: (attributes) => (attributes.raw ? { "data-monti-raw-mark": JSON.stringify(attributes.raw) } : {}),
			},
		};
	},
	parseHTML() {
		return [
			{
				tag: "span[data-monti-raw-mark]",
				getAttrs: (element) => {
					if (!(element instanceof HTMLElement)) return false;
					const parsed = parseJsonAttr(element.getAttribute("data-monti-raw-mark"));
					return isSafeRawMark(parsed) ? { raw: parsed } : false;
				},
			},
		];
	},
	renderHTML({ HTMLAttributes }) {
		return ["span", HTMLAttributes, 0];
	},
});

/** 슬라이스 1 TipTap 확장 구성을 만든다. */
export function createEditorExtensions(placeholder: string) {
	return [
		StarterKit.configure({
			trailingNode: false,
			code: false,
			heading: { levels: [1, 2, 3, 4, 5, 6] },
			link: {
				openOnClick: false,
				autolink: false,
				isAllowedUri: (url) => isSafeHref(url),
			},
		}),
		MontiCode,
		BlockIdExtension,
		MontiRawBlock,
		MontiFootnoteRef,
		MontiSup,
		MontiSub,
		MontiRawMark,
		Placeholder.configure({ placeholder }),
	];
}
