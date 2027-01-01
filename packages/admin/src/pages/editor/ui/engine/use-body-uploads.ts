import type { EditorView } from "@tiptap/pm/view";
import { useCallback, useEffect, useRef, useState } from "react";
import { orAbort } from "../../../../entities/media/api/upload.ts";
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
	/** 이번 시도를 그만두는 손잡이. 다시 시도하면 새것이다. */
	stop: AbortController;
}

const isImage = (file: File) => file.type.startsWith("image/");

function newUpload(file: File): BodyUpload {
	const dom = document.createElement("div");
	dom.contentEditable = "false";
	dom.className = "ma-upload";
	const preview = isImage(file) ? URL.createObjectURL(file) : undefined;
	return { id: crypto.randomUUID(), file, dom, preview, percent: 0, failed: false, stop: new AbortController() };
}

/**
 * 올리는 중이거나 차례를 기다리는 파일을 알리는 곳. 목록을 바꾸는 바로 그 자리에서 부른다.
 * 실패한 것은 끝난 것으로 본다. 같은 id로 두 번 끝나도(실패한 뒤 뺌) 된다.
 */
export interface UploadTracker {
	started: (id: string) => void;
	ended: (id: string) => void;
}

/** 본문에 바로 올리는 파일을 둘 미디어 폴더의 id, 또는 올릴 때마다 그 id를 찾아 주는 함수. */
export type UploadFolder = string | (() => string | Promise<string>);

/** 올릴 폴더. 정해 주지 않았으면 최상위(`null`)다. 찾지 못하거나 빈 값이면 최상위로 대신하지 않고 거절한다. */
async function folderIdOf(folder: UploadFolder | undefined): Promise<string | null> {
	if (folder === undefined) return null;
	const id = typeof folder === "function" ? await folder() : folder;
	if (typeof id !== "string" || id.trim() === "") throw new Error("올바르지 않은 업로드 폴더다");
	return id;
}

/** 편집기가 사라지면 남은 올리기를 그만두고 끝난 것으로 알린 뒤 미리보기를 놓아준다. */
function useCleanup(uploads: readonly BodyUpload[], tracker: { current: UploadTracker | undefined }) {
	const live = useRef(uploads);
	live.current = uploads;
	const previews = useRef<string[]>([]);
	useEffect(
		() => () => {
			for (const { id, stop } of live.current) {
				stop.abort();
				tracker.current?.ended(id);
			}
			for (const url of previews.current) URL.revokeObjectURL(url);
		},
		[tracker],
	);
	return previews;
}

/**
 * 붙여넣거나 끌어 놓은 파일을 `uploadFolder`(없으면 맨 위 폴더)로 올리고, 다 올라가면 그 자리에 이미지 · 파일 블록을 넣는다. 놓은 차례대로 하나씩 올린다.
 * `uploadTracker`는 나가거나 발행해도 되는지 화면이 알 수 있게 한다.
 */
export function useBodyUploads(uploadTracker?: UploadTracker, uploadFolder?: UploadFolder) {
	const { upload: send } = useMediaLibrary();
	const [uploads, setUploads] = useState<readonly BodyUpload[]>([]);
	const queue = useRef(Promise.resolve());
	const tracker = useRef(uploadTracker);
	tracker.current = uploadTracker;
	const folder = useRef(uploadFolder);
	folder.current = uploadFolder;
	const previews = useCleanup(uploads, tracker);
	const patch = useCallback((id: string, change: Partial<BodyUpload>) => {
		setUploads((was) => was.map((each) => (each.id === id ? { ...each, ...change } : each)));
	}, []);

	const run = useCallback(
		async (view: EditorView, { id, file, stop: { signal } }: BodyUpload) => {
			if (signal.aborted) return;
			try {
				const onProgress = (percent: number) => patch(id, { percent });
				// 폴더를 찾는 동안 그만두면 찾기를 기다리지 않는다. 끝나지 않는 찾기가 뒤의 파일까지 붙잡지 않는다.
				const folderId = await orAbort(folderIdOf(folder.current), signal);
				const item = await send(file, { folderId, onProgress, signal });
				const pos = view.isDestroyed ? null : uploadPos(view.state, id);
				if (pos === null) return;
				const node = view.state.schema.nodes[isImage(file) ? "image" : "file"]?.create({ mediaId: item.id });
				const tr = markUpload(view.state.tr, { remove: id });
				if (node) insertBlockAt(tr, pos, node);
				view.dispatch(tr);
				setUploads((was) => was.filter((each) => each.id !== id));
				tracker.current?.ended(id);
			} catch {
				if (signal.aborted) return;
				patch(id, { failed: true });
				tracker.current?.ended(id);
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
				tracker.current?.started(upload.id);
				enqueue(view, upload);
			}
		},
		[enqueue, previews],
	);
	const retry = useCallback(
		(view: EditorView, upload: BodyUpload) => {
			const again = { failed: false, percent: 0, stop: new AbortController() };
			patch(upload.id, again);
			tracker.current?.started(upload.id);
			enqueue(view, { ...upload, ...again });
		},
		[enqueue, patch],
	);
	/** 올리기를 그만두거나, 올리지 못한 파일을 본문에서 뺀다. */
	const dismiss = useCallback((view: EditorView, { id, stop }: BodyUpload) => {
		stop.abort();
		view.dispatch(markUpload(view.state.tr, { remove: id }));
		setUploads((was) => was.filter((each) => each.id !== id));
		tracker.current?.ended(id);
		view.focus();
	}, []);
	return { uploads, start, retry, dismiss };
}
