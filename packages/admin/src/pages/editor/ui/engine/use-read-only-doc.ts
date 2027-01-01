import type { Editor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import type { Doc } from "../../../../data/types.ts";
import type { SiteRegistry } from "../../model/block-registry.ts";
import { docToTiptap } from "../../model/doc-adapter.ts";
import { SKIP_CODE_TRACK } from "./code-rewrite.ts";

/** 읽기 전용이면 처음 그린 뒤 받은 다른 문서로 내용을 바꾼다. 고치는 편집기는 `key`로 새로 만든다(되돌리기 이력을 지킨다). */
export function useReadOnlyDoc(editor: Editor | null, readOnly: boolean, doc: Doc, site: SiteRegistry) {
	const shown = useRef(doc);
	useEffect(() => {
		if (!readOnly) {
			shown.current = doc;
			return;
		}
		if (!editor || editor.isDestroyed || shown.current === doc) return;
		shown.current = doc;
		const content = docToTiptap(doc, site.blocks, site.marks);
		editor.chain().setMeta(SKIP_CODE_TRACK, true).setContent(content, { emitUpdate: false }).run();
	}, [editor, readOnly, doc, site]);
}
