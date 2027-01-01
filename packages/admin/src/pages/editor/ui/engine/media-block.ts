import type { Editor } from "@tiptap/react";
import { useEffect, useState } from "react";
import { resolveMediaUrl } from "../../../../entities/media/model/media-refs.ts";
import { useMediaRef } from "../../../../entities/media/ui/media-library.tsx";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { MediaBlockType } from "../../model/media-adapter.ts";
import { removeBlock } from "./block-edits.ts";
import { addBelow } from "./block-transforms.ts";
import { editBody, setBlockAttrs, typeBlockAttr, useBodyHost } from "./body-host.tsx";

interface MediaBlockOf {
	editor: Editor;
	node: { attrs: Record<string, unknown> };
	getPos: () => number | undefined;
}

/** 블록에 직접 적힌 주소의 속성 이름. */
const ADDRESS = { image: "src", file: "url" } as const;

/** 본문 이미지 · 파일 블록이 함께 쓰는 것: 가리키는 미디어, 그릴 주소, 고르기 · 바꾸기 · 지우기. */
export function useMediaBlock(type: MediaBlockType, { editor, node, getPos }: MediaBlockOf) {
	const m = useMessages();
	const { readOnly, pickMedia } = useBodyHost();
	const ref = useMediaRef(node.attrs.mediaId);
	const url = ref.preview ?? resolveMediaUrl(ref.item, node.attrs[ADDRESS[type]]);
	const loading = ref.status === "loading" && url === undefined;
	// 주소가 없어도 파일을 찾았으면 파일 줄은 이름과 크기를 보인다.
	const usable = url !== undefined || (type === "file" && ref.item !== undefined);
	const problem = ref.status === "error" ? m.media.loadErrorTitle : m.editor[type].missing;
	const set = (attrs: Record<string, unknown>) => setBlockAttrs(editor, getPos(), attrs);
	const [touched, setTouched] = useState(editor.isFocused);
	useEffect(() => {
		const touch = () => setTouched(true);
		editor.on("focus", touch);
		return () => {
			editor.off("focus", touch);
		};
	}, [editor]);
	return {
		readOnly,
		touched,
		item: ref.item,
		url,
		loading,
		/** 그릴 수 없는 까닭. */
		problem: usable || loading ? null : problem,
		set,
		/** 글자를 쳐서 고치는 속성. 빈 글은 `null`로 둔다. */
		type: (name: "caption" | "alt" | "label", value: string) => typeBlockAttr(editor, getPos(), name, value || null),
		select: () => {
			setTouched(true);
			const pos = getPos();
			if (pos !== undefined) editor.commands.setNodeSelection(pos);
		},
		/** 블록 바로 아래의 빈 문단으로 커서를 옮긴다. 아래가 빈 문단이 아니면 새로 만든다. */
		writeBelow: () => {
			const pos = getPos();
			if (pos === undefined) return;
			editBody(editor, (tr) => {
				const { nodeAfter: block } = tr.doc.resolve(pos);
				const below = pos + (block?.nodeSize ?? 0);
				const next = tr.doc.resolve(below).nodeAfter;
				addBelow(tr, next?.type.name === "paragraph" && next.content.size === 0 ? below : pos);
			});
		},
		replace: () =>
			pickMedia({
				kind: type,
				// 직접 적힌 주소는 예전 파일의 것이므로 함께 비운다.
				onPick: ([item]) => item && set({ mediaId: item.id, [ADDRESS[type]]: null }),
			}),
		remove: () => {
			const pos = getPos();
			if (pos === undefined) return;
			editor
				.chain()
				.command(({ tr }) => {
					removeBlock(tr, pos);
					return true;
				})
				.focus(undefined, { scrollIntoView: false })
				.run();
		},
	};
}
