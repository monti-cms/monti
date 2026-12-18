import type { MediaItem } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import type { UploadProgress, UploadTransport } from "../../../shared/api/upload-transport.ts";

/** `signal`이 끊기면 `work`를 기다리지 않고 바로 그만둔다. 멈추지 못하는 전송기가 뒤의 파일까지 붙잡지 않는다. */
function orAbort<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
	if (!signal) return work;
	return new Promise((resolve, reject) => {
		const stop = () => reject(signal.reason);
		if (signal.aborted) stop();
		signal.addEventListener("abort", stop, { once: true });
		work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
	});
}

/** 브라우저에서 이미지 파일의 자연 해상도(`width` · `height`)를 읽는다. 이미지가 아니거나 해독 실패 시 `null`. */
async function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
	if (!file.type.startsWith("image/")) return null;
	if (typeof URL === "undefined" || typeof Image === "undefined") return null;
	const objectUrl = URL.createObjectURL(file);
	try {
		return await new Promise<{ width: number; height: number } | null>((resolve) => {
			const img = new Image();
			img.onload = () => {
				if (img.naturalWidth > 0 && img.naturalHeight > 0) {
					resolve({ width: img.naturalWidth, height: img.naturalHeight });
				} else {
					resolve(null);
				}
			};
			img.onerror = () => resolve(null);
			img.src = objectUrl;
		});
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}

/**
 * 새 미디어 파일 3단계 업로드(`startUpload` → 전송 → `media.create`). `signal`이 끊기면 기다리지 않고 실패로 끝난다. 등록 요청이 이미
 * 나갔으면 서버는 등록을 마치고, 그 결과는 `onRegistered`로 받는다.
 */
export async function uploadMediaFile(
	client: AdminClient,
	file: File,
	options: {
		folderId: string | null;
		transport: UploadTransport;
		onProgress?: UploadProgress;
		signal?: AbortSignal;
		/** 등록이 끝났을 때. 그만둔 뒤에 끝나도 부른다. */
		onRegistered?: (item: MediaItem) => void;
	},
): Promise<MediaItem> {
	const { folderId, transport, onProgress, signal, onRegistered } = options;
	signal?.throwIfAborted();
	const mimeType = file.type || "application/octet-stream";
	const ticket = await orAbort(client.media.startUpload({ mime_type: mimeType, size: file.size }), signal);
	await orAbort(transport(ticket, file, onProgress, signal), signal);
	const dims = await orAbort(readImageDimensions(file), signal);
	const created = client.media.create({
		key: ticket.key,
		folder_id: folderId,
		filename: file.name,
		...(dims ? { width: dims.width, height: dims.height } : {}),
	});
	if (onRegistered) void created.then(onRegistered, () => undefined);
	return orAbort(created, signal);
}

/** 파일을 하나씩 올린다. 실패한 파일은 건너뛰고 그 이름을 모은다. */
export async function uploadEach(
	files: readonly File[],
	upload: (file: File) => Promise<MediaItem>,
): Promise<{ uploaded: MediaItem[]; failed: string[] }> {
	const uploaded: MediaItem[] = [];
	const failed: string[] = [];
	for (const file of files) {
		try {
			uploaded.push(await upload(file));
		} catch {
			failed.push(file.name);
		}
	}
	return { uploaded, failed };
}

/** 기존 미디어 파일 3단계 교체(`startUpload` → 전송 → `media.update({ id, key, filename, width, height })`). */
export async function replaceMediaFile(
	client: AdminClient,
	id: string,
	file: File,
	options: {
		transport: UploadTransport;
		onProgress?: UploadProgress;
	},
): Promise<MediaItem | MediaItem[]> {
	const mimeType = file.type || "application/octet-stream";
	const ticket = await client.media.startUpload({ mime_type: mimeType, size: file.size });
	await options.transport(ticket, file, options.onProgress);
	const dims = await readImageDimensions(file);
	return client.media.update({
		id,
		key: ticket.key,
		filename: file.name,
		width: dims ? dims.width : null,
		height: dims ? dims.height : null,
	});
}
