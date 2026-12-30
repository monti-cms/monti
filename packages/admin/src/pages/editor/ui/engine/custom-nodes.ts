import { type Editor, mergeAttributes, Node, ReactNodeViewRenderer } from "@tiptap/react";
import { type BlockRegistry, type CustomBlock, childNodeName, customNodeName } from "../../model/block-registry.ts";
import { parseJsonAttr } from "./block-id.ts";
import { CustomBlockView } from "./custom-view.tsx";
import { wholeBlockKeys } from "./whole-block-keys.ts";

// 등록된 맞춤 블록마다 하나씩 만드는 편집 노드. 만들어 넣는 일은 `custom-edits.ts`가 한다.

type Attrs = Record<string, unknown>;

const isRecord = (value: unknown): value is Attrs =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** 노드가 담는 것. 자식을 정한 블록은 비어 있을 수 있다. */
function contentOf(registry: BlockRegistry, { holds, children }: CustomBlock): string {
	if (holds === "nothing") return "";
	if (holds === "text") return "inline*";
	return children ? `(${children.map((type) => childNodeName(registry, type)).join(" | ")})*` : "block+";
}

function customNode(registry: BlockRegistry, custom: CustomBlock) {
	const name = customNodeName(custom);
	const isLeaf = custom.holds === "nothing";
	return Node.create({
		name,
		group: "block",
		content: contentOf(registry, custom),
		atom: isLeaf,
		selectable: true,
		draggable: false,
		defining: true,
		// 자식을 정한 블록과 그 자식은 맨 앞의 Backspace나 빈 줄의 Enter로 갈라지지 않는다.
		isolating: custom.children !== undefined || custom.childOnly,
		addAttributes() {
			return {
				attrs: {
					default: null,
					parseHTML: (element) => {
						const attrs = parseJsonAttr(element.getAttribute("data-monti-attrs"));
						return isRecord(attrs) ? attrs : null;
					},
					renderHTML: ({ attrs }) => (attrs ? { "data-monti-attrs": JSON.stringify(attrs) } : {}),
				},
			};
		},
		parseHTML() {
			const mine = (element: HTMLElement) => element.getAttribute("data-monti-custom") === name && null;
			return [{ tag: "div[data-monti-custom]", getAttrs: mine }];
		},
		renderHTML({ HTMLAttributes }) {
			const attrs = mergeAttributes(HTMLAttributes, { "data-monti-custom": name });
			return isLeaf ? ["div", attrs] : ["div", attrs, 0];
		},
		addNodeView() {
			// 글을 담는 블록은 사이트가 `<p>` · `<h2>` 안에 그릴 수 있어 편집 칸도 `span`이다.
			return ReactNodeViewRenderer(CustomBlockView, custom.holds === "text" ? { contentDOMElementTag: "span" } : {});
		},
		addProseMirrorPlugins() {
			return [wholeBlockKeys(this.editor as Editor, name)];
		},
	});
}

/** 등록된 맞춤 블록들의 편집 노드. */
export const customNodes = (registry: BlockRegistry) =>
	[...registry.values()].map((custom) => customNode(registry, custom));
