import type { EditorView } from "@tiptap/pm/view";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMediaLibrary } from "../../../../entities/media/ui/media-library.tsx";
import { insertBlockAt } from "./block-edits.ts";
import { markUpload, uploadPos } from "./upload-plugin.ts";

/** 본문에 바로 올리는 파일 하나. */
export interface BodyUpload {
	id: string;
	file: File;
	/** 본문 안의 자리. 여기에 올리는 모습을 그린다. */
	dom: HTMLElement;
	/** 올리는 동안 보일 이미지(`blob:`). */
	preview?: string;
	percent: number;
	failed: boolean;
}

const isImage = (file: File) => file.type.startsWith("image/");

function newUpload(file: File): BodyUpload {
	const dom = document.createElement("div");
	dom.contentEditable = "false";
	dom.className = "ma-upload";
	const preview = isImage(file) ? URL.createObjectURL(file) : undefined;
	return { id: crypto.randomUUID(), file, dom, preview, percent: 0, failed: false };
}

/** 붙여넣거나 끌어 놓은 파일을 맨 위 폴더로 올리고, 다 올라가면 그 자리에 이미지 · 파일 블록을 넣는다. 놓은 차례대로 하나씩 올린다. */
export function useBodyUploads() {
	const { upload: send } = useMediaLibrary();
	const [uploads, setUploads] = useState<readonly BodyUpload[]>([]);
	const queue = useRef(Promise.resolve());
	const previews = useRef<string[]>([]);
	const patch = useCallback((id: string, change: Partial<BodyUpload>) => {
		setUploads((was) => was.map((each) => (each.id === id ? { ...each, ...change } : each)));
	}, []);

	useEffect(
		() => () => {
			for (const url of previews.current) URL.revokeObjectURL(url);
		},
		[],
	);

	const run = useCallback(
		async (view: EditorView, { id, file }: BodyUpload) => {
			if (view.isDestroyed || uploadPos(view.state, id) === null) return;
			try {
				const item = await send(file, { folderId: null, onProgress: (percent) => patch(id, { percent }) });
				if (view.isDestroyed) return;
				const pos = uploadPos(view.state, id);
				const node = view.state.schema.nodes[isImage(file) ? "image" : "file"]?.create({ mediaId: item.id });
				const tr = markUpload(view.state.tr, { remove: id });
				if (pos !== null && node) insertBlockAt(tr, pos, node);
				view.dispatch(tr);
				setUploads((was) => was.filter((each) => each.id !== id));
			} catch {
				patch(id, { failed: true });
			}
		},
		[patch, send],
	);
	const enqueue = useCallback(
		(view: EditorView, upload: BodyUpload) => {
			queue.current = queue.current.then(() => run(view, upload));
		},
		[run],
	);

	const start = useCallback(
		(view: EditorView, files: readonly File[], pos: number) => {
			for (const upload of files.map(newUpload)) {
				if (upload.preview) previews.current.push(upload.preview);
				view.dispatch(markUpload(view.state.tr, { add: { id: upload.id, pos, dom: upload.dom } }));
				setUploads((was) => [...was, upload]);
				enqueue(view, upload);
			}
		},
		[enqueue],
	);
	const retry = useCallback(
		(view: EditorView, upload: BodyUpload) => {
			patch(upload.id, { failed: false, percent: 0 });
			enqueue(view, upload);
		},
		[enqueue, patch],
	);
	return { uploads, start, retry };
}
