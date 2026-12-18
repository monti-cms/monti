import type { MediaItem, Out } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";

type UploadTicket = Out<"media", "startUpload">;

/** 전송한 만큼의 퍼센트(`0..100` 정수)를 받는 함수. */
export type UploadProgress = (percent: number) => void;

/**
 * 발급받은 업로드 주소로 파일 바이트를 전송하는 함수. 진행률을 아는 전송기는 `onProgress`로 알리고, 그만둘 수 있는 전송기는 `signal`이
 * 끊기면 보내기를 멈춘다.
 */
export type UploadTransport = (
	ticket: UploadTicket,
	file: File,
	onProgress?: UploadProgress,
	signal?: AbortSignal,
) => Promise<void>;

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

/** 파일을 PUT으로 보낸다. `fetch`는 올린 만큼을 알려 주지 않아 `XMLHttpRequest`를 쓴다. */
const putWithProgress: UploadTransport = (ticket, file, onProgress, signal) =>
	new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("PUT", ticket.url);
		for (const [name, value] of Object.entries(ticket.headers)) xhr.setRequestHeader(name, value);
		xhr.upload.onprogress = (event) => {
			if (event.lengthComputable && event.total > 0) onProgress?.(Math.round((event.loaded / event.total) * 100));
		};
		xhr.onload = () => {
			if (xhr.status >= 200 && xhr.status < 300) resolve();
			else reject(new Error(`업로드가 ${xhr.status} 응답으로 실패했다`));
		};
		xhr.onerror = () => reject(new Error("업로드 중 연결이 끊겼다"));
		xhr.onabort = () => reject(new Error("업로드가 중단됐다"));
		signal?.addEventListener("abort", () => xhr.abort(), { once: true });
		xhr.send(file);
	});

/** 기본 전송기: 메모리 픽스처 주소(`memory://`)는 즉시 성공하고, 실제 HTTP 주소는 PUT으로 전송한다. */
const defaultUploadTransport: UploadTransport = async (ticket, file, onProgress, signal) => {
	if (ticket.url.startsWith("memory://")) {
		onProgress?.(100);
		return;
	}
	await putWithProgress(ticket, file, onProgress, signal);
};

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

/** 새 미디어 파일 3단계 업로드(`startUpload` → 전송 → `media.create`). `signal`이 끊기면 실패로 끝나고 등록하지 않는다. */
export async function uploadMediaFile(
	client: AdminClient,
	file: File,
	options: {
		folderId: string | null;
		transport?: UploadTransport;
		onProgress?: UploadProgress;
		signal?: AbortSignal;
	},
): Promise<MediaItem> {
	const { folderId, onProgress, signal } = options;
	signal?.throwIfAborted();
	const mimeType = file.type || "application/octet-stream";
	const ticket = await orAbort(client.media.startUpload({ mime_type: mimeType, size: file.size }), signal);
	const transport = options.transport ?? defaultUploadTransport;
	await orAbort(transport(ticket, file, onProgress, signal), signal);
	const dims = await orAbort(readImageDimensions(file), signal);
	const created = client.media.create({
		key: ticket.key,
		folder_id: folderId,
		filename: file.name,
		...(dims ? { width: dims.width, height: dims.height } : {}),
	});
	return orAbort(created, signal);
}

/** 기존 미디어 파일 3단계 교체(`startUpload` → 전송 → `media.update({ id, key, filename, width, height })`). */
export async function replaceMediaFile(
	client: AdminClient,
	id: string,
	file: File,
	options?: {
		transport?: UploadTransport;
		onProgress?: UploadProgress;
	},
): Promise<MediaItem | MediaItem[]> {
	const mimeType = file.type || "application/octet-stream";
	const ticket = await client.media.startUpload({ mime_type: mimeType, size: file.size });
	const transport = options?.transport ?? defaultUploadTransport;
	await transport(ticket, file, options?.onProgress);
	const dims = await readImageDimensions(file);
	return client.media.update({
		id,
		key: ticket.key,
		filename: file.name,
		width: dims ? dims.width : null,
		height: dims ? dims.height : null,
	});
}
