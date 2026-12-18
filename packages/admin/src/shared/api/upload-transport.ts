import type { Out } from "../../data/types.ts";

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

/** 실제 서버: 받은 주소로 PUT을 보낸다. `fetch`는 올린 만큼을 알려 주지 않아 `XMLHttpRequest`를 쓴다. */
export const putFile: UploadTransport = (ticket, file, onProgress, signal) =>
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
