import { AdminClientError } from "../shared/api/client.ts";
import type { MemoryClientOptions } from "../shared/api/memory-client.ts";
import type { UploadTransport } from "../shared/api/upload-transport.ts";

/** 파일별 안전한 이유와 모르는 오류를 섞어 실제 업로드 흐름을 관찰한다. */
export function uploadRejectionWitness() {
	const requests: unknown[] = [];
	const registrations: unknown[] = [];
	const transfers: string[] = [];
	const secret = "synthetic-hidden-upload-value";
	const rejected = {
		"image/heic": new AdminClientError("BAD_REQUEST", secret, { reason: "upload_mime_not_allowed" }),
		"image/svg+xml": new AdminClientError("BAD_REQUEST", secret, {
			reason: "upload_size_out_of_range",
			max_bytes: secret,
		}),
		"application/octet-stream": new AdminClientError("BAD_REQUEST", secret, { reason: "unknown" }),
		"application/pdf": new AdminClientError("INTERNAL_ERROR", secret, { reason: "upload_mime_not_allowed" }),
	};
	const failOn: MemoryClientOptions["failOn"] = {
		"media.startUpload": (input) => {
			requests.push(input);
			const { mime_type, size } = input as { mime_type: string; size: number };
			if (size > 1024) {
				return new AdminClientError("BAD_REQUEST", secret, {
					reason: "upload_size_out_of_range",
					min_bytes: 1,
					max_bytes: 1024,
				});
			}
			return Object.hasOwn(rejected, mime_type) ? rejected[mime_type as keyof typeof rejected] : undefined;
		},
		"media.create": (input) => {
			registrations.push(input);
			return undefined;
		},
	};
	const uploadTransport: UploadTransport = async (_ticket, file) => {
		transfers.push(file.name);
	};
	return {
		secret,
		failOn,
		uploadTransport,
		reset() {
			requests.length = registrations.length = transfers.length = 0;
		},
		files: () => [
			new File(["ok"], "ok.png", { type: "image/png" }),
			new File(["bad"], "photo.heic", { type: "image/heic" }),
			new File([new Uint8Array(1025)], "large.png", { type: "image/png" }),
			new File(["bad"], "malformed.svg", { type: "image/svg+xml" }),
			new File(["bad"], "unknown.bin", { type: "application/octet-stream" }),
			new File(["bad"], "internal.pdf", { type: "application/pdf" }),
		],
		calls: () => ({
			requests: requests.length,
			transferred: [...transfers],
			registered: registrations.map((input) => (input as { filename: string }).filename),
		}),
	};
}

/** 긴 이름도 20건 전부 안내 영역 안에서 읽을 수 있어야 한다. */
export function longRejectedFiles() {
	return Array.from(
		{ length: 20 },
		(_, i) => new File(["bad"], `image-${i + 1}-${"longname".repeat(15)}.heic`, { type: "image/heic" }),
	);
}

export async function uploadNoticeGeometry(alert: HTMLElement, outer: HTMLElement) {
	const details = alert.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]');
	const last = alert.querySelector<HTMLElement>("li:last-child");
	if (!details || !last) throw new Error("upload detail list missing");
	const bounds = alert.getBoundingClientRect();
	const outerBounds = outer.getBoundingClientRect();
	const bounded =
		details.clientHeight > 0 && details.clientHeight <= 160 && details.scrollHeight > details.clientHeight;
	const horizontal = details.scrollWidth <= details.clientWidth + 1;
	details.scrollTop = details.scrollHeight;
	await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
	const detailBounds = details.getBoundingClientRect();
	const lastBounds = last.getBoundingClientRect();
	return {
		visible: bounds.top >= outerBounds.top - 1 && bounds.bottom <= outerBounds.bottom + 1,
		withinWidth: bounds.left >= outerBounds.left - 1 && bounds.right <= outerBounds.right + 1,
		bounded,
		horizontal,
		reachable: lastBounds.top >= detailBounds.top - 1 && lastBounds.bottom <= detailBounds.bottom + 1,
		count: alert.querySelectorAll("li").length,
	};
}
