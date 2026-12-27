import type { Out } from "../../data/types.ts";
import { hasHiddenCharacters, isSameOriginPath } from "../lib/same-origin-path.ts";
import { abortReasonOf } from "./call.ts";

// 파일 바이트를 보내는 일은 서버마다 다르다. 그래서 앱이 클라이언트와 함께 전송기를 건넨다(`AdminClientProvider`).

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

/** 브라우저 밖(단위 테스트 등)에서 상대 주소를 풀 때 쓰는 출처. 어디에도 닿지 않는다. */
const FALLBACK_ORIGIN = "https://monti.invalid";

function pageOrigin(): string {
	const origin = globalThis.location?.origin;
	return origin !== undefined && /^https?:/.test(origin) ? origin : FALLBACK_ORIGIN;
}

/** 파일을 보내도 되는 주소인지. `http(s)://` 절대 주소와, `XMLHttpRequest`가 풀어도 이 페이지의 출처에 남는 `/...`만 받는다. */
function isUploadUrl(url: string): boolean {
	if (hasHiddenCharacters(url)) return false;
	if (/^https?:\/\//i.test(url)) return URL.canParse(url);
	const origin = pageOrigin();
	return isSameOriginPath(url, origin, globalThis.document?.baseURI || origin);
}

/**
 * 실제 서버: 받은 주소로 PUT을 보낸다. `fetch`는 올린 만큼을 알려 주지 않아 `XMLHttpRequest`를 쓴다. 주소의 서명과 헤더는 비밀이라
 * 어떤 오류 메시지에도 싣지 않는다.
 */
export const putFile: UploadTransport = (ticket, file, onProgress, signal) =>
	new Promise((resolve, reject) => {
		if (signal?.aborted) return reject(abortReasonOf(signal));
		if (!isUploadUrl(ticket.url)) return reject(new Error("파일을 보낼 수 없는 업로드 주소다"));
		const xhr = new XMLHttpRequest();
		const onAbort = () => xhr.abort();
		const stopListening = () => signal?.removeEventListener("abort", onAbort);
		xhr.upload.onprogress = (event) => {
			if (event.lengthComputable && event.total > 0) onProgress?.(Math.round((event.loaded / event.total) * 100));
		};
		xhr.onload = () => {
			stopListening();
			if (xhr.status >= 200 && xhr.status < 300) resolve();
			else reject(new Error(`업로드가 ${xhr.status} 응답으로 실패했다`));
		};
		xhr.onerror = () => {
			stopListening();
			reject(new Error("업로드 중 연결이 끊겼다"));
		};
		xhr.onabort = () => {
			stopListening();
			reject(signal?.aborted ? abortReasonOf(signal) : new Error("업로드가 중단됐다"));
		};
		try {
			xhr.open("PUT", ticket.url);
			for (const [name, value] of Object.entries(ticket.headers)) xhr.setRequestHeader(name, value);
			signal?.addEventListener("abort", onAbort, { once: true });
			xhr.send(file);
		} catch {
			// 브라우저가 던지는 오류에는 주소나 헤더 값이 들어 있을 수 있다.
			stopListening();
			reject(new Error("업로드 요청을 만들지 못했다"));
		}
	});
