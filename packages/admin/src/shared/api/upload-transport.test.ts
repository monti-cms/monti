import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type FakeXhr, installFakeXhr } from "../../fixtures/fake-xhr.ts";
import { putFile, type UploadTransport } from "./upload-transport.ts";

/** 이 주소와 헤더로 발급받은 업로드 티켓. */
const ticketOf = (url: string, headers: Record<string, string> = {}): Parameters<UploadTransport>[0] => ({
	key: "00000003-0000-4000-8000-000000000001",
	url,
	headers,
});

const SECRET_HEADERS = { authorization: "Bearer secret-hdr" };
const SIGNED_TICKET = ticketOf("https://store.dev/k-1?sig=secret-sig", SECRET_HEADERS);

const aFile = () => new File(["bytes"], "a.png", { type: "image/png" });

let xhr: ReturnType<typeof installFakeXhr>;

beforeEach(() => {
	xhr = installFakeXhr();
});

afterEach(() => {
	xhr.restore();
	vi.unstubAllGlobals();
});

/** 지금까지 만든 유일한 가짜 요청. */
function sentXhr(): FakeXhr {
	const [first] = xhr.sent;
	if (first === undefined) throw new Error("XMLHttpRequest가 만들어지지 않았다");
	return first;
}

/** 거절된 값. 성공했으면 시험이 실패하도록 던진다. */
async function failureOf(work: Promise<unknown>): Promise<unknown> {
	try {
		await work;
	} catch (error) {
		return error;
	}
	throw new Error("거절되어야 하는데 성공했다");
}

const messageOf = async (work: Promise<unknown>) => String(await failureOf(work));

/** 등록 · 해제한 `abort` 리스너를 지켜보는 신호로 업로드를 시작한다. */
function startObservedUpload() {
	const controller = new AbortController();
	const added = vi.spyOn(controller.signal, "addEventListener");
	const removed = vi.spyOn(controller.signal, "removeEventListener");
	const settled = putFile(SIGNED_TICKET, aFile(), undefined, controller.signal).catch(() => undefined);
	const listener = () => added.mock.calls.find(([type]) => type === "abort")?.[1];
	return { controller, removed, settled, listener };
}

describe("putFile 핵심 요구사항", () => {
	it("ADM-API-20 발급받은 주소와 헤더로 파일을 PUT 전송하고 계산 가능한 진행률만 정수로 알린다", async () => {
		const file = aFile();
		const percents: number[] = [];
		const done = putFile(SIGNED_TICKET, file, (percent) => percents.push(percent));
		const request = sentXhr();
		request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 3 });
		request.upload.onprogress?.({ lengthComputable: true, loaded: 3, total: 3 });
		request.upload.onprogress?.({ lengthComputable: false, loaded: 3, total: 0 });
		request.respond(204);

		// ADM-API-20.1
		expect(request).toMatchObject({
			method: "PUT",
			url: SIGNED_TICKET.url,
			headers: SIGNED_TICKET.headers,
			body: file,
		});
		// ADM-API-20.2
		expect(percents).toEqual([33, 100]);
		// ADM-API-20.3
		await expect(done).resolves.toBeUndefined();
	});

	it("ADM-API-42 동일 출처 상대 경로로 발급된 업로드 주소로 파일을 PUT 전송한다", async () => {
		const file = aFile();
		const done = putFile(ticketOf("/uploads/k-1", { "content-type": "image/png" }), file);
		const request = sentXhr();
		request.respond(200);

		// ADM-API-42.1
		expect(request).toMatchObject({ method: "PUT", url: "/uploads/k-1", body: file });
		// ADM-API-42.2
		await expect(done).resolves.toBeUndefined();
	});
});

describe("putFile 경계 · 방어 검증", () => {
	it("ADM-API-36 허용되지 않은 스킴의 업로드 주소는 요청을 열지 않고 거절하며 주소와 헤더 비밀을 노출하지 않는다", async () => {
		const ticket = ticketOf("javascript:alert(1)?sig=secret-sig", SECRET_HEADERS);
		// ADM-API-36.1
		expect(await messageOf(putFile(ticket, aFile()))).not.toMatch(/secret-sig|secret-hdr/);
		// ADM-API-36.2
		expect(xhr.sent).toHaveLength(0);
	});

	it("ADM-API-38 프로토콜 상대 업로드 주소는 요청을 열지 않고 거절한다", async () => {
		const ticket = ticketOf("//evil.example/upload?sig=secret-sig");
		// ADM-API-38.1
		expect(await messageOf(putFile(ticket, aFile()))).not.toMatch(/secret-sig|evil\.example/);
		// ADM-API-38.2
		expect(xhr.sent).toHaveLength(0);
	});

	it("ADM-API-41 역슬래시로 다른 출처를 가리키는 상대 업로드 주소는 요청을 열지 않고 거절한다", async () => {
		const ticket = ticketOf("/\\evil.example/upload?sig=secret-sig");
		// ADM-API-41.1
		expect(await messageOf(putFile(ticket, aFile()))).not.toMatch(/secret-sig|evil\.example/);
		// ADM-API-41.2
		expect(xhr.sent).toHaveLength(0);
	});

	it("ADM-API-21 업로드 주소가 오류 상태로 거절하면 서명 주소와 헤더 비밀 없이 실패한다", async () => {
		const done = messageOf(putFile(SIGNED_TICKET, aFile()));
		sentXhr().respond(403);
		const message = await done;
		// ADM-API-21.1
		expect(message).toContain("403");
		// ADM-API-21.2
		expect(message).not.toMatch(/secret-sig|secret-hdr/);
	});

	it("ADM-API-22 업로드 도중 네트워크 연결이 끊기면 서명 주소와 헤더 비밀 없이 실패한다", async () => {
		const done = messageOf(putFile(SIGNED_TICKET, aFile()));
		sentXhr().onerror?.();
		const message = await done;
		// ADM-API-22.1
		expect(message).toContain("연결이 끊겼다");
		// ADM-API-22.2
		expect(message).not.toMatch(/secret-sig|secret-hdr/);
	});

	it("ADM-API-23 업로드 시작 전에 이미 취소된 신호면 요청을 열지 않고 원래 취소 사유로 실패한다", async () => {
		const reason = { kind: "그만두기" };
		const controller = new AbortController();
		controller.abort(reason);
		// ADM-API-23.1
		expect(await failureOf(putFile(SIGNED_TICKET, aFile(), undefined, controller.signal))).toBe(reason);
		// ADM-API-23.2
		expect(xhr.sent).toHaveLength(0);
	});

	it("ADM-API-24 업로드 도중 신호가 취소되면 진행 중인 전송을 중단하고 원래 취소 사유로 실패한다", async () => {
		const reason = { kind: "그만두기" };
		const controller = new AbortController();
		const done = failureOf(putFile(SIGNED_TICKET, aFile(), undefined, controller.signal));
		controller.abort(reason);
		// ADM-API-24.1
		expect(sentXhr().abortCalls).toBe(1);
		// ADM-API-24.2
		expect(await done).toBe(reason);
	});

	it("ADM-API-25 업로드가 성공으로 끝나면 즉시 취소 리스너를 제거하고 이후 취소되어도 중단하지 않는다", async () => {
		const { controller, removed, settled, listener } = startObservedUpload();
		sentXhr().respond(200);
		// ADM-API-25.1
		expect(removed).toHaveBeenCalledWith("abort", listener());
		await settled;
		controller.abort();
		// ADM-API-25.2
		expect(sentXhr().abortCalls).toBe(0);
	});

	it("ADM-API-37 업로드가 오류 상태로 실패하면 즉시 취소 리스너를 제거하고 이후 취소되어도 중단하지 않는다", async () => {
		const { controller, removed, settled, listener } = startObservedUpload();
		sentXhr().respond(403);
		// ADM-API-37.1
		expect(removed).toHaveBeenCalledWith("abort", listener());
		await settled;
		controller.abort();
		// ADM-API-37.2
		expect(sentXhr().abortCalls).toBe(0);
	});

	it("ADM-API-40 업로드 도중 네트워크 오류가 나면 즉시 취소 리스너를 제거하고 이후 취소되어도 중단하지 않는다", async () => {
		const { controller, removed, settled, listener } = startObservedUpload();
		sentXhr().onerror?.();
		// ADM-API-40.1
		expect(removed).toHaveBeenCalledWith("abort", listener());
		await settled;
		controller.abort();
		// ADM-API-40.2
		expect(sentXhr().abortCalls).toBe(0);
	});

	it("회귀: 같은 호스트를 가리켜도 `//`나 `/\\`로 시작하는 업로드 주소는 요청을 열지 않고 거절한다", async () => {
		const urls = ["//monti.invalid/k?sig=secret-sig", "/\\monti.invalid/k?sig=secret-sig"];
		const messages = await Promise.all(urls.map((url) => messageOf(putFile(ticketOf(url), aFile()))));
		expect(messages.join()).not.toMatch(/secret-sig|monti\.invalid/);
		expect(xhr.sent).toHaveLength(0);
	});

	it("회귀: 앞뒤 공백이나 탭 · 줄바꿈이 섞인 업로드 주소는 요청을 열지 않고 거절한다", async () => {
		const urls = [
			" https://store.dev/k",
			"https://store.dev/k ",
			"/up\tloads/k",
			"/\n/evil.example/k",
			"https://store.dev/\u0000k",
		];
		const messages = await Promise.all(urls.map((url) => messageOf(putFile(ticketOf(url), aFile()))));
		expect(new Set(messages).size).toBe(1);
		expect(xhr.sent).toHaveLength(0);
	});

	it("회귀: 문서의 기준 주소가 다른 출처면 상대 업로드 주소를 열지 않고 거절한다", async () => {
		vi.stubGlobal("document", { baseURI: "https://other.example/" });
		expect(await messageOf(putFile(ticketOf("/uploads/k-1"), aFile()))).not.toContain("other.example");
		expect(xhr.sent).toHaveLength(0);
	});

	it("회귀: 취소 사유가 null이어도 시작 전이든 전송 중이든 null 그대로 실패한다", async () => {
		const early = new AbortController();
		early.abort(null);
		expect(await failureOf(putFile(SIGNED_TICKET, aFile(), undefined, early.signal))).toBeNull();
		expect(xhr.sent).toHaveLength(0);

		const late = new AbortController();
		const done = failureOf(putFile(SIGNED_TICKET, aFile(), undefined, late.signal));
		late.abort(null);
		expect(await done).toBeNull();
		expect(sentXhr().abortCalls).toBe(1);
	});

	it("회귀: 요청을 준비하다 브라우저가 던진 오류에 헤더 값이 들어 있어도 드러내지 않는다", async () => {
		vi.spyOn(XMLHttpRequest.prototype, "setRequestHeader").mockImplementation((_name, value) => {
			throw new SyntaxError(`'${value}' is not a valid HTTP header field value.`);
		});
		expect(await messageOf(putFile(SIGNED_TICKET, aFile()))).not.toContain("secret-hdr");
	});
});
