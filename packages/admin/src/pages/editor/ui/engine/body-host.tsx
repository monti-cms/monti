import { type Anchor, useScrollViewport } from "@monti-cms/ui";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { createContext, useContext } from "react";
import type { MediaItem } from "../../../../data/types.ts";
import type { AdminEditorSlashItem } from "../../../../entities/plugin/plugin.ts";
import type { BlockRegistry, CustomBlock } from "../../model/block-registry.ts";
import type { MarkRegistry } from "../../model/mark-registry.ts";

interface BodyMediaRequest {
	/** `image`는 이미지만 고른다. */
	kind: "image" | "file";
	/** 여러 개를 함께 고른다. */
	many?: boolean;
	/** 고른 차례대로 준다. 고르지 않고 닫으면 부르지 않는다. */
	onPick: (items: readonly MediaItem[]) => void;
}

/** 넣기 전에 받을 속성. */
export interface AttrRequest {
	custom: CustomBlock;
	/** 입력 창이 가리킬 곳. */
	anchor: Anchor;
	/** 검사를 통과한 속성을 준다. 그만두면 부르지 않는다. */
	onSubmit: (attrs: Record<string, unknown>) => void;
}

/** 플러그인 `/` 슬래시 항목이 연 선택 창 요청. */
export interface PluginSlashRequest {
	key: string;
	item: AdminEditorSlashItem;
	anchor: Anchor;
}

/** 본문 블록이 편집 화면에 부탁하는 것. */
export interface BodyHost {
	readOnly: boolean;
	/** 미디어 피커를 연다. */
	pickMedia: (request: BodyMediaRequest) => void;
	/** 등록된 맞춤 블록. */
	registry: BlockRegistry;
	/** 등록된 맞춤 마크. */
	marks: MarkRegistry;
	/** 넣기 전에 속성을 받아야 하는 맞춤 블록의 입력 창을 연다. */
	askAttrs: (request: AttrRequest) => void;
	/** 플러그인 `/` 슬래시 항목의 선택 창을 연다. */
	openPluginSlash: (request: PluginSlashRequest) => void;
}

const BodyHostContext = createContext<BodyHost | null>(null);

export const BodyHostProvider = BodyHostContext.Provider;

export function useBodyHost(): BodyHost {
	const host = useContext(BodyHostContext);
	if (host === null) throw new Error("BodyEditor 안에서만 쓸 수 있다");
	return host;
}

/** 본문을 한 번에 고치고 초점을 본문에 둔다(`focus: false`면 두지 않는다). `edit`이 한 일은 되돌리기 한 번에 함께 되돌아온다. */
export function editBody(editor: Editor, edit: (tr: Transaction) => void, { scroll = true, focus = true } = {}): void {
	const edited = editor.chain().command(({ tr }) => {
		edit(tr);
		return true;
	});
	(focus ? edited.focus(undefined, { scrollIntoView: scroll }) : edited).run();
}

/** 본문이 놓인 편집 영역. 분할 화면에서는 번역 칸(`source-split-target`) 안으로 한정해 원문 칸 클릭·가리킴이 본문을 건드리지 않게 한다. */
export function useCanvas(editor: Editor | null): Element | null {
	const viewport = useScrollViewport();
	const splitTarget = editor?.view.dom.closest('[data-slot="source-split-target"]');
	if (splitTarget) return splitTarget;
	return viewport === undefined ? (editor?.view.dom ?? null) : viewport;
}

/** 블록 하나의 속성만 바꾼다. 노드를 새로 갈지 않아 고른 상태가 남는다. */
export function setBlockAttrs(editor: Editor, pos: number | undefined, attrs: Record<string, unknown>): void {
	if (pos === undefined) return;
	const tr = editor.state.tr;
	for (const [name, value] of Object.entries(attrs)) tr.setNodeAttribute(pos, name, value);
	editor.view.dispatch(tr);
}

/** 이어지고 있는 속성 입력. `doc`은 마지막 글자까지 들어간 문서다. */
interface AttrTyping {
	id: string;
	pos: number;
	part: string;
	doc: ProseMirrorNode;
}

const typing = new WeakMap<Editor, AttrTyping>();
let typings = 0;

/**
 * 글자를 쳐서 고치는 속성(설명 · 대체 텍스트 · 파일 이름 · 코드 언어)을 바꾼다. 글자마다 문서에 바로 들어가지만, 같은 칸에 이어 친
 * 글자는 되돌리기 한 번에 함께 되돌아온다. 속성 하나에 여러 칸이 담겼으면 `part`로 칸을 가린다. 이력은 같은 `composition`의 변경을 한 묶음으로 본다.
 * 지키는 스토리: `body-media.stories.tsx`의 "회귀: 이미지 설명에 이어 친 글자는 되돌리기 한 번에 함께 되돌아온다".
 */
export function typeBlockAttr(
	editor: Editor,
	pos: number | undefined,
	name: string,
	value: unknown,
	part = name,
): void {
	if (pos === undefined) return;
	const last = typing.get(editor);
	const continues = last && last.pos === pos && last.part === part && last.doc === editor.state.doc;
	const id = continues ? last.id : `attr-${++typings}`;
	editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, name, value).setMeta("composition", id));
	typing.set(editor, { id, pos, part, doc: editor.state.doc });
}
