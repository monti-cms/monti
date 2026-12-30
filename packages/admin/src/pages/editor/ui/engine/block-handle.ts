import type { Anchor } from "@monti-cms/ui";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { EditorBlockViewProps } from "../../../../shared/lib/editor-block-view.ts";
import { type CustomBlock, customNodeName } from "../../model/block-registry.ts";
import { isSavableAttrs } from "../../model/pasted-block.ts";
import { changeAttrs } from "../../model/zod-attrs.ts";
import { removeBlock } from "./block-edits.ts";
import { editBody, setBlockAttrs, useBodyHost } from "./body-host.tsx";
import { appendChildren, childStart, customAround, newChildNode, newCustomNode } from "./custom-edits.ts";

// 본문의 맞춤 블록 하나를 고치는 동작. 본문의 단추와 사이트의 `editorComponents`가 함께 쓴다.

type GetPos = () => number | undefined;

/** 컨테이너의 끝에 자식을 더하는 일. 더할 수 있는 종류(`choices`)와, 필요하면 속성이나 파일을 먼저 받아 넣는 `add`. */
export function useAddChild(editor: Editor, getPos: GetPos, childTypes: readonly string[]) {
	const host = useBodyHost();
	const { registry } = host;
	const { schema } = editor;
	const append = (nodes: readonly (ProseMirrorNode | null | undefined)[]) => {
		const pos = getPos();
		const made = nodes.filter((node): node is ProseMirrorNode => Boolean(node));
		if (pos !== undefined) editBody(editor, (tr) => appendChildren(tr, pos, made));
	};
	/** `anchor`는 입력 창이 가리킬 곳이다. */
	const add = (type: string, anchor: Anchor | null) => {
		const custom = registry.get(type);
		const start = childStart(registry, type);
		if (start === "ready") append([newChildNode(schema, registry, type)]);
		else if (start === "pick-media") {
			host.pickMedia({
				kind: type === "image" ? "image" : "file",
				many: true,
				onPick: (items) => append(items.map(({ id }) => schema.nodes[type]?.create({ mediaId: id }))),
			});
		} else if (start && custom && anchor) {
			const onSubmit = (attrs: Record<string, unknown>) => append([newCustomNode(schema, registry, custom, attrs)]);
			host.askAttrs({ custom, anchor, onSubmit });
		}
	};
	return { choices: childTypes.filter((type) => childStart(registry, type) !== null), add };
}

const NO_CHILDREN: readonly string[] = [];

type BlockHandle = Pick<EditorBlockViewProps, "readOnly" | "setAttrs" | "addChild" | "remove" | "selectOuter">;

/** `editorComponents`에 넘기는 편집 동작. 부르는 순간의 본문을 읽고 고친다. */
export function useBlockHandle(
	editor: Editor,
	getPos: GetPos,
	custom: CustomBlock | undefined,
	anchorOf: () => Anchor | null,
): BlockHandle {
	const m = useMessages().editor.custom;
	const { readOnly } = useBodyHost();
	const { choices, add } = useAddChild(editor, getPos, custom?.children ?? NO_CHILDREN);
	if (readOnly || !custom) return { readOnly, setAttrs: () => false, remove: () => {} };

	/** 지금 이 블록이 있는 자리. 그새 지워졌으면 `null`이다. */
	const here = () => {
		const pos = getPos();
		const node = pos === undefined ? null : editor.state.doc.nodeAt(pos);
		return pos !== undefined && node?.type.name === customNodeName(custom) ? { pos, node } : null;
	};
	const outerOf = () => {
		const at = here();
		return at && customAround(editor.state.doc.resolve(at.pos));
	};
	const [first] = choices;
	return {
		readOnly,
		setAttrs: (patch) => {
			const at = here();
			if (!at || !isSavableAttrs(patch)) return false;
			const { attrs, errors } = changeAttrs(custom, at.node.attrs.attrs ?? {}, patch, m);
			if (errors) return false;
			setBlockAttrs(editor, at.pos, { attrs });
			return true;
		},
		addChild:
			first === undefined
				? undefined
				: (type = first) => {
						if (choices.includes(type)) add(type, anchorOf());
					},
		remove: () => {
			const at = here();
			if (at) editBody(editor, (tr) => removeBlock(tr, at.pos), { scroll: false });
		},
		selectOuter: outerOf()
			? () => {
					const outer = outerOf();
					if (outer) editor.chain().setNodeSelection(outer.pos).focus(undefined, { scrollIntoView: false }).run();
				}
			: undefined,
	};
}
