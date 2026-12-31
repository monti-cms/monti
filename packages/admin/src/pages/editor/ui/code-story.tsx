// 코드 블록 스토리가 함께 쓰는 사이트의 코드 편집기와 조작. 화면 코드는 이 파일을 가져오지 않는다.

import { waitFor } from "storybook/test";
import { z } from "zod";
import type { EditorCodeBlockConfig, EditorCodeBlockProps } from "../../../shared/lib/editor-code-block.ts";
import type { SiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { clip, editorOf } from "./story-harness.tsx";

/** 받은 props를 블록 `id`마다 적어 두는 코드 편집기. */
export function codeProbe(onTextEdit?: EditorCodeBlockConfig["onTextEdit"]) {
	const views: Record<string, EditorCodeBlockProps> = {};
	const Editor = (props: EditorCodeBlockProps) => {
		views[props.block.id] = props;
		return <section data-code={props.block.id}>{props.children}</section>;
	};
	/** 블록 `id`가 마지막으로 받은 props. 그려질 때까지 기다린다. */
	const find = (id: string) =>
		waitFor(() => {
			const view = views[id];
			if (!view) throw new Error(`코드 블록 ${id}가 아직 그려지지 않았다`);
			return view;
		});
	return { views, find, codeEditor: { Editor, onTextEdit } satisfies EditorCodeBlockConfig };
}

export const CODE_MARKS = {
	marks: [
		{ type: "tooltip", attrs: z.object({ text: z.string().min(1) }) },
		{ type: "codeTip", attrs: z.object({ text: z.string().min(1) }) },
		{ type: "codeFold", attrs: z.object({ open: z.boolean().optional() }) },
	],
	editorMarks: { codeTip: { scope: "code" }, codeFold: { scope: "code" } },
} as const satisfies SiteBlocks;

/** 본문 문서에서 블록 `id`의 자리. */
function posOf(body: HTMLElement, id: string): number {
	let found = -1;
	editorOf(body).state.doc.descendants((node, pos) => {
		if (node.attrs.blockId === id) found = pos;
		return found < 0;
	});
	if (found < 0) throw new Error(`본문에 블록 ${id}가 없다`);
	return found;
}

/** 글 블록 `id`의 `from`~`to` 글자를 고른다. 하나만 주면 커서를 둔다. */
export function selectIn(body: HTMLElement, id: string, from: number, to = from) {
	const start = posOf(body, id) + 1;
	editorOf(body)
		.chain()
		.focus()
		.setTextSelection({ from: start + from, to: start + to })
		.run();
}

/** 블록 `id`를 통째로 고른다. */
export const selectBlock = (body: HTMLElement, id: string) =>
	editorOf(body).chain().focus().setNodeSelection(posOf(body, id)).run();

/** 고른 것을 복사한 클립보드. */
export function copied(body: HTMLElement): DataTransfer {
	const clipboardData = new DataTransfer();
	body.dispatchEvent(new ClipboardEvent("copy", { clipboardData, bubbles: true, cancelable: true }));
	return clipboardData;
}

/** 커서 자리에 글을 붙여넣는다. */
export function pasteText(body: HTMLElement, value: string) {
	const data = new DataTransfer();
	data.setData("text/plain", value);
	clip(body, "paste", data);
}
