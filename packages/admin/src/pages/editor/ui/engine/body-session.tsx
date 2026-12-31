import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import { createContext, useContext, useMemo, useRef } from "react";
import type { Doc } from "../../../../data/types.ts";
import type { EditorBodySession } from "../../../../shared/lib/editor-body.ts";
import { tiptapToDoc } from "../../model/doc-adapter.ts";
import type { MarkRegistry } from "../../model/mark-registry.ts";
import type { TiptapDoc } from "../../model/tiptap-json.ts";
import { bodyEdit, markRanges } from "./body-edit.ts";
import { revealBlock } from "./reveal-block.ts";
import type { useBodyMode } from "./use-body-mode.ts";

const BodySessionContext = createContext<EditorBodySession | null>(null);

export const BodySessionProvider = BodySessionContext.Provider;

/** 지금 본문을 다루는 손잡이. */
export function useBodySession(): EditorBodySession {
	const session = useContext(BodySessionContext);
	if (session === null) throw new Error("BodyEditor 안에서만 쓸 수 있다");
	return session;
}

const converted = new WeakMap<ProseMirrorNode, Doc>();

/** 편집 문서를 저장하는 모양으로. 같은 문서는 한 번만 바꿔, 바뀌지 않은 본문은 늘 같은 객체다. */
export function docOf(node: ProseMirrorNode): Doc {
	const known = converted.get(node);
	if (known) return known;
	const doc = tiptapToDoc(node.toJSON() as TiptapDoc);
	converted.set(node, doc);
	return doc;
}

interface BodySessionInput {
	editor: Editor | null;
	scope: string;
	readOnly: boolean;
	marks: MarkRegistry;
	blockLinks: EditorBodySession["blockLinks"];
	picking: Pick<ReturnType<typeof useBodyMode>, "mode" | "start" | "end">;
}

const NO_DOC: Doc = { blocks: [] };

/** 본문 하나의 손잡이를 만든다. 함수들은 부르는 순간의 본문을 읽고, 편집기가 사라졌으면 아무것도 하지 않는다. */
export function useOpenSession({ editor, scope, readOnly, marks, blockLinks, picking }: BodySessionInput) {
	const live = useRef({ readOnly, marks });
	live.current = { readOnly, marks };
	const { mode, start, end } = picking;
	return useMemo((): EditorBodySession => {
		const open = () => (editor && !editor.isDestroyed ? editor : null);
		return {
			scope,
			get doc() {
				const node = open()?.state.doc;
				return node ? docOf(node) : NO_DOC;
			},
			blockLinks,
			marksOf: (type) => {
				const node = open()?.state.doc;
				return node ? markRanges(node, type) : [];
			},
			applyEdit: (edit) => {
				const now = open();
				const tr = now && !live.current.readOnly ? bodyEdit(now.state, live.current.marks, edit) : null;
				if (!now || !tr) return false;
				// 이 변경이 고르기의 끝이다. 문서가 바뀌어 그만둔 것으로 보지 않게 먼저 끝낸다.
				end();
				now.view.dispatch(tr);
				return true;
			},
			revealBlock: (blockId, detail) => {
				const now = open();
				return now ? revealBlock(now.view.dom, blockId, detail) : false;
			},
			mode,
			startMode: start,
			endMode: () => void end(),
		};
	}, [editor, scope, blockLinks, mode, start, end]);
}

/** 창이 닫힌 뒤에 부른 쓰기를 받지 않는 손잡이. 읽기는 그대로다. */
export function whileLive(body: EditorBodySession, isLive: () => boolean): EditorBodySession {
	return {
		...body,
		get doc() {
			return body.doc;
		},
		applyEdit: (edit) => isLive() && body.applyEdit(edit),
		startMode: (mode) => {
			if (isLive()) body.startMode(mode);
		},
	};
}
