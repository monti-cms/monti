import { readUploadRejectionDetails, type UploadRejectionDetails } from "@monti-cms/core/rules";
import type { MediaItem } from "../../../data/types.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import type { UploadProgress, UploadTransport } from "../../../shared/api/upload-transport.ts";
import { readImageDimensions } from "./image-dimensions.ts";

/** `signal`이 끊기면 `work`를 기다리지 않고 바로 그만둔다. 멈추지 못하는 전송기가 뒤의 파일까지 붙잡지 않는다. */
export function orAbort<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
	if (!signal) return work;
	return new Promise((resolve, reject) => {
		const stop = () => reject(signal.reason);
		if (signal.aborted) stop();
		signal.addEventListener("abort", stop, { once: true });
		work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
	});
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

export interface UploadFailure {
	/** 같은 이름을 고른 경우도 묶음 안에서 각 실패를 구별한다. */
	id: number;
	filename: string;
	details?: UploadRejectionDetails;
}

export interface UploadFailureReport {
	succeeded: number;
	failed: readonly UploadFailure[];
}

/** 정해진 도메인 거절 상세만 남긴다. 임의 오류 원문은 렌더링하지 않는다. */
function failureOf(id: number, filename: string, error: unknown): UploadFailure {
	const details =
		error instanceof AdminClientError && error.code === "BAD_REQUEST"
			? readUploadRejectionDetails(error.details)
			: undefined;
	return { id, filename, details };
}

/** 파일을 하나씩 올린다. 실패한 파일은 건너뛰고 안전한 이유만 함께 모은다. */
export async function uploadEach(
	files: readonly File[],
	upload: (file: File) => Promise<MediaItem>,
): Promise<{ uploaded: MediaItem[]; failed: UploadFailure[] }> {
	const uploaded: MediaItem[] = [];
	const failed: UploadFailure[] = [];
	for (const file of files) {
		try {
			uploaded.push(await upload(file));
		} catch (error) {
			failed.push(failureOf(failed.length, file.name, error));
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
