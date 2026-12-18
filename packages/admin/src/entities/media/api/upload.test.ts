import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminClient } from "../../../shared/api/client.ts";
import { putFile } from "../../../shared/api/upload-transport.ts";
import { uploadMediaFile } from "./upload.ts";

/** 보낸 요청을 적어 두고, 시험이 정한 때에 끝나는 `XMLHttpRequest`. */
class FakeXhr {
	static last: FakeXhr | undefined;
	sent: unknown[] = [];
	status = 0;
	upload: { onprogress?: (event: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
	onload?: () => void;
	onerror?: () => void;
	onabort?: () => void;
	constructor() {
		FakeXhr.last = this;
	}
	open(...args: unknown[]) {
		this.sent.push(args);
	}
	setRequestHeader(...args: unknown[]) {
		this.sent.push(args);
	}
	send(body: unknown) {
		this.sent.push(body);
	}
	abort() {
		this.sent.push("abort");
		this.onabort?.();
	}
	finish(status: number) {
		this.status = status;
		this.onload?.();
	}
}

const file = new File(["bytes"], "spec.pdf", { type: "application/pdf" });

/** HTTP 주소를 주는 클라이언트로 `file`을 올리기 시작한다. */
async function startUpload(signal?: AbortSignal) {
	vi.stubGlobal("XMLHttpRequest", FakeXhr);
	FakeXhr.last = undefined;
	const created: unknown[] = [];
	const media = {
		startUpload: async () => ({
			key: "k-1",
			url: "https://store.dev/k-1",
			headers: { "content-type": "application/pdf" },
		}),
		create: async (input: unknown) => {
			created.push(input);
			return { id: "m-1" };
		},
	};
	const percents: number[] = [];
	const done = uploadMediaFile({ media } as unknown as AdminClient, file, {
		folderId: null,
		transport: putFile,
		onProgress: (percent) => percents.push(percent),
		signal,
	});
	// 거절을 나중에 확인하는 시험에서 처리하지 않은 거절로 잡히지 않게 한다.
	done.catch(() => undefined);
	const xhr = await vi.waitFor(() => {
		if (!FakeXhr.last?.sent.includes(file)) throw new Error("아직 보내지 않았다");
		return FakeXhr.last;
	});
	return { done, created, percents, xhr };
}

afterEach(() => vi.unstubAllGlobals());

describe("미디어 올리기", () => {
	it("받은 주소로 머리와 함께 PUT을 보내고 진행률을 알린 뒤 등록한다", async () => {
		const { done, created, percents, xhr } = await startUpload();
		xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 3 });
		xhr.upload.onprogress?.({ lengthComputable: false, loaded: 2, total: 0 });
		xhr.upload.onprogress?.({ lengthComputable: true, loaded: 3, total: 3 });
		const before = created.length;
		xhr.finish(204);
		expect(await done).toEqual({ id: "m-1" });
		expect({ sent: xhr.sent, percents, before, created }).toEqual({
			sent: [["PUT", "https://store.dev/k-1"], ["content-type", "application/pdf"], file],
			percents: [33, 100],
			before: 0,
			created: [{ key: "k-1", folder_id: null, filename: "spec.pdf" }],
		});
	});

	it("저장소가 거절하거나 연결이 끊기면 실패하고 등록하지 않는다", async () => {
		const refused = await startUpload();
		refused.xhr.finish(403);
		await expect(refused.done).rejects.toThrow("403");
		const cut = await startUpload();
		cut.xhr.onerror?.();
		await expect(cut.done).rejects.toThrow();
		expect([refused.created, cut.created]).toEqual([[], []]);
	});

	it("그만두면 요청을 끊고, 늦게 끝난 응답이 와도 등록하지 않는다", async () => {
		const stop = new AbortController();
		const { done, created, xhr } = await startUpload(stop.signal);
		stop.abort();
		await expect(done).rejects.toThrow();
		xhr.finish(200);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect([xhr.sent.at(-1), created]).toEqual(["abort", []]);
	});

	it("멈추지 못하는 전송기라도 그만두면 기다리지 않는다", async () => {
		const stop = new AbortController();
		const media = { startUpload: async () => ({ key: "k-1", url: "https://store.dev/k-1", headers: {} }) };
		const hung = uploadMediaFile({ media } as unknown as AdminClient, file, {
			folderId: null,
			transport: () => new Promise(() => undefined),
			signal: stop.signal,
		});
		stop.abort();
		await expect(hung).rejects.toThrow();
	});

	it("등록 요청이 나간 뒤 그만두면 기다리지 않고 실패하고, 등록이 끝나면 그 미디어를 onRegistered로 알린다", async () => {
		const stop = new AbortController();
		let finishCreate = (_item: unknown) => {};
		let asked = 0;
		const media = {
			startUpload: async () => ({ key: "k-1", url: "https://store.dev/k-1", headers: {} }),
			create: () => {
				asked += 1;
				return new Promise((resolve) => {
					finishCreate = resolve;
				});
			},
		};
		const registered: unknown[] = [];
		const done = uploadMediaFile({ media } as unknown as AdminClient, file, {
			folderId: null,
			transport: async () => undefined,
			signal: stop.signal,
			onRegistered: (item) => registered.push(item),
		});
		done.catch(() => undefined);
		await vi.waitFor(() => {
			if (asked === 0) throw new Error("아직 등록을 요청하지 않았다");
		});
		stop.abort();
		await expect(done).rejects.toThrow();
		finishCreate({ id: "m-1" });
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(registered).toEqual([{ id: "m-1" }]);
	});
});
