import { type Monti, MontiError } from "@monti-cms/core";
import { assertMaxBytes, MAX_BYTES_LIMIT, normalizePath, safeMediaPath } from "../store/path";
import type { ExportedMedia, TransferSource, TransferTarget } from "../types";

/** `url`이 `http:` 또는 `https:`인지 확인한다(그 외 스킴은 `BAD_REQUEST`). */
function assertHttpUrl(url: string, id: string): void {
	const parsed = URL.parse(url);
	if (parsed === null || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) {
		throw new MontiError("BAD_REQUEST", `미디어 "${id}"의 주소는 http 또는 https여야 한다`);
	}
}

/** 응답 본문을 스트림으로 읽으며 `maxBytes`를 넘으면 즉시 취소하고 `BAD_REQUEST`를 던진다. */
async function readBoundedBody(response: Response, maxBytes: number, id: string): Promise<Uint8Array> {
	const reader = response.body?.getReader();
	if (reader === undefined) return new Uint8Array(0);
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		for (let step = await reader.read(); !step.done; step = await reader.read()) {
			total += step.value.byteLength;
			if (total > maxBytes) {
				await reader.cancel().catch(() => undefined);
				throw new MontiError("BAD_REQUEST", `미디어 "${id}" 크기가 상한(${maxBytes}바이트)을 넘는다`);
			}
			chunks.push(step.value);
		}
	} finally {
		reader.releaseLock();
	}
	return concatChunks(chunks, total);
}

function concatChunks(chunks: Uint8Array[], total: number): Uint8Array {
	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

function isAbortError(error: unknown): boolean {
	return error instanceof Error && error.name === "AbortError";
}

/** 미디어 1건을 HTTP로 내려받는다. 리다이렉트·비허용 스킴·크기 초과는 `BAD_REQUEST`, 실패 시 URL 쿼리·헤더를 노출하지 않는다. */
async function downloadOne(item: ExportedMedia, maxBytes: number, signal?: AbortSignal): Promise<Uint8Array> {
	if (item.url === undefined) throw new MontiError("BAD_REQUEST", `미디어 "${item.id}"에 다운로드 주소가 없다`);
	assertHttpUrl(item.url, item.id);
	try {
		const response = await fetch(item.url, { redirect: "error", signal });
		if (!response.ok) {
			throw new MontiError(
				"BAD_REQUEST",
				`미디어 "${item.id}"(${item.filename}) 다운로드 실패: HTTP ${response.status}`,
			);
		}
		return await readBoundedBody(response, maxBytes, item.id);
	} catch (error) {
		if (error instanceof MontiError || isAbortError(error)) throw error;
		throw new MontiError("BAD_REQUEST", `미디어 "${item.id}"(${item.filename}) 다운로드 요청에 실패했다`);
	}
}

/** 번들의 모든 미디어 바이너리를 내려받아 `target`의 안전한 `media/<id>[.<ext>]`에 쓰고 `url`을 `file`로 바꾼 목록을 돌려준다. */
export async function downloadMediaFiles(
	media: ExportedMedia[],
	target: TransferTarget,
	maxMediaBytes: number | undefined,
	signal?: AbortSignal,
): Promise<ExportedMedia[]> {
	const limit = maxMediaBytes === undefined ? MAX_BYTES_LIMIT : assertMaxBytes(maxMediaBytes);
	const out: ExportedMedia[] = [];
	for (const item of media) {
		const bytes = await downloadOne(item, limit, signal);
		const file = safeMediaPath(item.id, item.filename);
		await target.write(file, bytes);
		const { url: _url, ...rest } = item;
		out.push({ ...rest, size: bytes.byteLength, file });
	}
	return out;
}

export interface LoadedMediaBinary {
	item: ExportedMedia;
	bytes: Uint8Array;
}

/** 번들의 미디어 바이너리를 업로드 전에 모두 읽어 경로·존재·`size`·`maxMediaBytes`를 검증한다. */
export async function readMediaFiles(
	media: ExportedMedia[],
	source: TransferSource,
	maxMediaBytes: number | undefined,
): Promise<LoadedMediaBinary[]> {
	const limit = maxMediaBytes === undefined ? MAX_BYTES_LIMIT : assertMaxBytes(maxMediaBytes);
	const loaded: LoadedMediaBinary[] = [];
	for (const item of media) {
		if (item.file === undefined) {
			throw new MontiError("BAD_REQUEST", `미디어 "${item.id}"에 번들 파일 경로(file)가 없다`);
		}
		const relPath = normalizePath(item.file);
		const bytes = await source.read(relPath, { maxBytes: limit });
		if (bytes === null) throw new MontiError("BAD_REQUEST", `미디어 파일이 번들에 없다: ${relPath}`);
		if (item.size !== undefined && bytes.byteLength !== item.size) {
			throw new MontiError("BAD_REQUEST", `미디어 파일 크기가 메타데이터와 다르다: ${relPath}`);
		}
		loaded.push({ item, bytes });
	}
	return loaded;
}

/** 검증된 미디어 바이너리들을 `media.startUpload` + HTTP `PUT`으로 올리고 `oldId -> key` 매핑을 돌려준다. */
export async function uploadMediaFiles(
	monti: Monti,
	files: LoadedMediaBinary[],
	signal?: AbortSignal,
): Promise<Record<string, string>> {
	const mediaKeys: Record<string, string> = {};
	for (const { item, bytes } of files) {
		const ticket = await monti.media.startUpload({ mime_type: item.mime_type, size: bytes.byteLength });
		assertHttpUrl(ticket.url, item.id);
		await putMediaBytes(ticket.url, ticket.headers, bytes, item, signal);
		mediaKeys[item.id] = ticket.key;
	}
	return mediaKeys;
}

async function putMediaBytes(
	url: string,
	headers: Record<string, string>,
	bytes: Uint8Array,
	item: ExportedMedia,
	signal?: AbortSignal,
): Promise<void> {
	let response: Response;
	try {
		const body = Uint8Array.from(bytes).buffer;
		response = await fetch(url, { method: "PUT", headers, body, redirect: "error", signal });
	} catch (error) {
		if (isAbortError(error)) throw error;
		throw new MontiError("BAD_REQUEST", `미디어 "${item.id}"(${item.filename}) 업로드 요청에 실패했다`);
	}
	if (!response.ok) {
		throw new MontiError("BAD_REQUEST", `미디어 "${item.id}"(${item.filename}) 업로드 실패: HTTP ${response.status}`);
	}
}
