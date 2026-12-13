import type { MediaItem, Out } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";

type UploadTicket = Out<"media", "startUpload">;

/** 발급받은 업로드 주소로 파일 바이트를 전송하는 함수. */
export type UploadTransport = (ticket: UploadTicket, file: File) => Promise<void>;

/** 기본 전송기: 메모리 픽스처 주소(`memory://`)는 즉시 성공하고, 실제 HTTP 주소는 PUT으로 전송한다. */
async function defaultUploadTransport(ticket: UploadTicket, file: File): Promise<void> {
	if (ticket.url.startsWith("memory://")) return;
	const response = await fetch(ticket.url, {
		method: "PUT",
		headers: ticket.headers,
		body: file,
	});
	if (!response.ok) {
		throw new Error(`Upload failed with status ${response.status}`);
	}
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

/** 새 미디어 파일 3단계 업로드(`startUpload` → 전송 → `media.create`). */
export async function uploadMediaFile(
	client: AdminClient,
	file: File,
	options: {
		folderId: string | null;
		transport?: UploadTransport;
	},
): Promise<MediaItem> {
	const mimeType = file.type || "application/octet-stream";
	const ticket = await client.media.startUpload({ mime_type: mimeType, size: file.size });
	const transport = options.transport ?? defaultUploadTransport;
	await transport(ticket, file);
	const dims = await readImageDimensions(file);
	return client.media.create({
		key: ticket.key,
		folder_id: options.folderId,
		filename: file.name,
		...(dims ? { width: dims.width, height: dims.height } : {}),
	});
}

/** 기존 미디어 파일 3단계 교체(`startUpload` → 전송 → `media.update({ id, key, filename, width, height })`). */
export async function replaceMediaFile(
	client: AdminClient,
	id: string,
	file: File,
	options?: {
		transport?: UploadTransport;
	},
): Promise<MediaItem | MediaItem[]> {
	const mimeType = file.type || "application/octet-stream";
	const ticket = await client.media.startUpload({ mime_type: mimeType, size: file.size });
	const transport = options?.transport ?? defaultUploadTransport;
	await transport(ticket, file);
	const dims = await readImageDimensions(file);
	return client.media.update({
		id,
		key: ticket.key,
		filename: file.name,
		width: dims ? dims.width : null,
		height: dims ? dims.height : null,
	});
}
