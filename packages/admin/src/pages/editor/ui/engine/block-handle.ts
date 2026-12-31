import type { BlockRenderProps } from "@monti-cms/render";
import type { Anchor } from "@monti-cms/ui";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { type Editor, useEditorState } from "@tiptap/react";
import type { Block } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { EditorBlockViewProps } from "../../../../shared/lib/editor-block-view.ts";
import { type CustomBlock, customNodeName, customNodeOf } from "../../model/block-registry.ts";
import { nodeToBlock } from "../../model/doc-adapter.ts";
import { isSavableAttrs, MAX_DEPTH } from "../../model/pasted-block.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { changeAttrs } from "../../model/zod-attrs.ts";
import { removeBlock } from "./block-edits.ts";
import { editBody, setBlockAttrs, useBodyHost } from "./body-host.tsx";
import { changeCodeAttrs, isPlainPatch, levelsOf } from "./code-child.ts";
import {
	appendChildren,
	childIndexAt,
	childOf,
	childStart,
	customAround,
	enter,
	newChildNode,
	newCustomNode,
} from "./custom-edits.ts";
import { outerDepth } from "./paste-check.ts";

// 본문의 맞춤 블록 하나를 고치는 동작. 본문의 단추와 사이트의 `editorComponents`가 함께 쓴다.

type GetPos = () => number | undefined;

type Attrs = Readonly<Record<string, unknown>>;

/** 본문에 있는 블록 하나. */
interface Spot {
	pos: number;
	node: ProseMirrorNode;
}

/** 지금 `pos`에 있는 `custom` 블록. 그새 지워졌거나 다른 블록이면 `null`이다. */
function spotOf(editor: Editor, getPos: GetPos, custom: CustomBlock | undefined): Spot | null {
	const pos = getPos();
	const node = pos === undefined ? null : editor.state.doc.nodeAt(pos);
	return custom && pos !== undefined && node?.type.name === customNodeName(custom) ? { pos, node } : null;
}

/** 컨테이너의 자식으로 `levels`단계짜리 블록을 더해도 저장할 수 있는 깊이인지. */
const hasRoom = (editor: Editor, { pos }: Spot, levels: number): boolean =>
	outerDepth(editor.state.doc.resolve(pos)) + 1 + levels <= MAX_DEPTH;

/** 블록의 속성에 `patch`를 합친 것. 저장할 수 없거나 정의에 맞지 않으면 `null`이다. */
function useMergedAttrs() {
	const m = useMessages().editor.custom;
	return (custom: CustomBlock, before: Attrs, patch: Attrs): Attrs | null => {
		if (!isSavableAttrs(patch)) return null;
		const { attrs, errors } = changeAttrs(custom, before, patch, m);
		return errors ? null : attrs;
	};
}

/** 자식과 함께 바꿀 컨테이너의 속성으로 쓸 수 있는지. 적지 않았으면 바꾸지 않는다. */
const isOwnPatch = (ownPatch: unknown): boolean => ownPatch === undefined || isPlainPatch(ownPatch);

/** 자식을 더하면서 함께 바꿀 것: 자식의 속성(`attrs`, 적으면 묻지 않는다)과 컨테이너의 속성(`ownPatch`), 입력 창이 가리킬 곳. */
interface Addition {
	anchor: Anchor | null;
	attrs?: Attrs;
	ownPatch?: Attrs;
}

/** 컨테이너의 끝에 자식을 더하는 일. 묻지 않고 더할 수 있는 종류(`choices`)와, 필요하면 속성이나 파일을 먼저 받아 넣는 `add`. */
export function useAddChild(editor: Editor, getPos: GetPos, custom: CustomBlock | undefined) {
	const host = useBodyHost();
	const merge = useMergedAttrs();
	const { registry } = host;
	const { schema } = editor;
	/** 컨테이너에 `ownPatch`를 합친 속성. 바꿀 것이 없으면 지금 속성이다. */
	const ownAttrs = ({ node }: Spot, ownPatch: Attrs | undefined): Attrs | null =>
		custom && ownPatch ? merge(custom, node.attrs.attrs ?? {}, ownPatch) : node.attrs.attrs;
	/** 자식을 더하고 컨테이너의 속성을 함께 바꾼다. 하나라도 맞지 않으면 아무것도 바꾸지 않는다. */
	const append = (nodes: readonly (ProseMirrorNode | null | undefined)[], ownPatch: Attrs | undefined): boolean => {
		const at = spotOf(editor, getPos, custom);
		const made = nodes.filter((node): node is ProseMirrorNode => Boolean(node));
		if (!at || made.length === 0) return false;
		const levels = made.map((node) => levelsOf(nodeToBlock(node.toJSON() as TiptapNode) as Block));
		if (!hasRoom(editor, at, Math.max(...levels))) return false;
		const own = ownAttrs(at, ownPatch);
		if (ownPatch && !own) return false;
		editBody(editor, (tr) => {
			closeHistory(tr);
			if (ownPatch) tr.setNodeAttribute(at.pos, "attrs", own);
			appendChildren(tr, at.pos, made);
		});
		return true;
	};
	const add = (type: string, { anchor, attrs, ownPatch }: Addition): boolean => {
		const child = registry.get(type);
		if (!custom?.children?.includes(type) || !isOwnPatch(ownPatch)) return false;
		if (type === "codeBlock" && attrs !== undefined) {
			const own = changeCodeAttrs({}, attrs);
			return own ? append([schema.nodes.codeBlock?.create(own)], ownPatch) : false;
		}
		if (attrs) {
			const own = child && merge(child, {}, attrs);
			return own ? append([newCustomNode(schema, registry, child, own)], ownPatch) : false;
		}
		const start = childStart(registry, type);
		if (start === "ready") return append([newChildNode(schema, registry, type)], ownPatch);
		// 넣지 못할 것을 묻지 않는다. 묻는 동안 본문이 바뀔 수 있어 넣을 때 다시 검사한다.
		const at = spotOf(editor, getPos, custom);
		if (!start || !at || !hasRoom(editor, at, 1) || (ownPatch && !ownAttrs(at, ownPatch))) return false;
		if (start === "pick-media") {
			host.pickMedia({
				kind: type === "image" ? "image" : "file",
				many: true,
				onPick: (items) =>
					append(
						items.map(({ id }) => schema.nodes[type]?.create({ mediaId: id })),
						ownPatch,
					),
			});
			return true;
		}
		if (!child || !anchor) return false;
		const onSubmit = (own: Record<string, unknown>) => append([newCustomNode(schema, registry, child, own)], ownPatch);
		host.askAttrs({ custom: child, anchor, onSubmit });
		return true;
	};
	return { choices: (custom?.children ?? []).filter((type) => childStart(registry, type) !== null), add };
}

/** 직계 자식을 고치는 동작. 자식과 이 블록의 속성을 되돌리기 한 번에 함께 바꾼다. */
function useChildEdits(editor: Editor, getPos: GetPos, custom: CustomBlock | undefined) {
	const { registry } = useBodyHost();
	const merge = useMergedAttrs();
	const childAt = (index: number) => {
		const at = spotOf(editor, getPos, custom);
		const child = at && childOf(at.node, at.pos, index);
		return at && child ? { at, child } : null;
	};
	/** 이 블록의 속성과 자식을 함께 바꾼다. 속성이 맞지 않으면 아무것도 바꾸지 않는다. */
	const commit = (
		{ pos, node }: Spot,
		ownPatch: Attrs | undefined,
		edit: (tr: Transaction) => void,
		focus: boolean,
	) => {
		if (!isOwnPatch(ownPatch)) return false;
		const own = custom && ownPatch ? merge(custom, node.attrs.attrs ?? {}, ownPatch) : undefined;
		if (own === null) return false;
		const change = (tr: Transaction) => {
			closeHistory(tr);
			if (own) tr.setNodeAttribute(pos, "attrs", own);
			edit(tr);
		};
		editBody(editor, change, { scroll: false, focus });
		return true;
	};
	return {
		focusChild: (index: number) => {
			const found = childAt(index);
			if (found) editBody(editor, (tr) => enter(tr, found.child.pos));
			return found !== null;
		},
		setChildAttrs: (index: number, patch: Attrs, ownPatch?: Attrs) => {
			const found = childAt(index);
			if (found?.child.node.type.name === "codeBlock") {
				const own = changeCodeAttrs(found.child.node.attrs, patch);
				if (!own) return false;
				const edit = (tr: Transaction) => {
					for (const [name, value] of Object.entries(own)) tr.setNodeAttribute(found.child.pos, name, value);
				};
				return commit(found.at, ownPatch, edit, false);
			}
			const child = found && registry.get(customNodeOf(found.child.node.type.name)?.type ?? "");
			const attrs = child && merge(child, found.child.node.attrs.attrs ?? {}, patch);
			if (!attrs) return false;
			return commit(found.at, ownPatch, (tr) => tr.setNodeAttribute(found.child.pos, "attrs", attrs), false);
		},
		removeChild: (index: number, ownPatch?: Attrs) => {
			const found = childAt(index);
			return found ? commit(found.at, ownPatch, (tr) => removeBlock(tr, found.child.pos), true) : false;
		},
	};
}

type BlockHandle = Omit<EditorBlockViewProps, keyof BlockRenderProps | "selected">;

/** `editorComponents`에 넘기는 편집 동작. 부르는 순간의 본문을 읽고 고친다. */
export function useBlockHandle(
	editor: Editor,
	getPos: GetPos,
	custom: CustomBlock | undefined,
	anchorOf: () => Anchor | null,
): BlockHandle {
	const { readOnly } = useBodyHost();
	const merge = useMergedAttrs();
	const { choices, add } = useAddChild(editor, getPos, custom);
	const children = useChildEdits(editor, getPos, custom);
	const holdsBlocks = custom?.holds === "blocks" && !readOnly;
	const here = () => spotOf(editor, getPos, custom);
	const childAt = useEditorState({
		editor,
		selector: () => {
			const at = holdsBlocks ? here() : null;
			return at && childIndexAt(editor.state.selection, at.node, at.pos);
		},
	});
	if (readOnly || !custom) return { readOnly, childAt: null, setAttrs: () => false, remove: () => {} };

	const outerOf = () => {
		const at = here();
		return at && customAround(editor.state.doc.resolve(at.pos));
	};
	const [first] = choices;
	return {
		readOnly,
		childAt,
		...(holdsBlocks ? children : {}),
		setAttrs: (patch) => {
			const at = here();
			const attrs = at && merge(custom, at.node.attrs.attrs ?? {}, patch);
			if (!attrs) return false;
			setBlockAttrs(editor, at.pos, { attrs });
			return true;
		},
		// 자동으로 넣을 수 있는 종류가 없어도 속성을 직접 받으면 넣을 수 있다.
		addChild: custom.children?.length
			? (type = first, attrs, ownPatch) => type !== undefined && add(type, { anchor: anchorOf(), attrs, ownPatch })
			: undefined,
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
