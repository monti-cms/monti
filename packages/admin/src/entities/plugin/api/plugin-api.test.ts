import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { MediaItem } from "../../../data/types.ts";
import type { AdminCall } from "../../../shared/api/call.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { createPluginApi } from "./plugin-api.ts";

interface InboxServerResource {
	archive(input: { id: string }): Promise<{ ok: true; id: string }>;
}

interface EntriesSubset {
	create(input: { collection: string; locale: string; fields: Record<string, unknown> }): Promise<{
		id: string;
		collection: string;
		fields: Record<string, unknown>;
	}>;
	list(input?: { collection: string }): Promise<{ items: unknown[]; total: number }>;
}

function caughtError(fn: () => unknown): unknown {
	try {
		fn();
	} catch (error) {
		return error;
	}
	return undefined;
}

type UploadHandler = NonNullable<NonNullable<Parameters<typeof createPluginApi>[2]>["upload"]>;

const uploadedItem = { id: "m-1", filename: "a.png" } as MediaItem;
const pngFile = () => new File(["bytes"], "a.png", { type: "image/png" });

/** 업로드 핸들러 하나로 만든 API. 서버 작업은 부르지 않는다. */
const uploadApi = (upload?: UploadHandler, queryClient = new QueryClient()) =>
	createPluginApi(vi.fn<AdminCall>(), queryClient, { upload });

describe("플러그인 데이터 API", () => {
	it("ADM-PLG-18 플러그인이 서버 작업을 호출할 때 입력과 시험 실행·취소 옵션이 그대로 전달된다", async () => {
		const call = vi.fn<AdminCall>(async () => ({ ok: true, id: "m1" }));
		const api = createPluginApi(call, new QueryClient());
		const { signal } = new AbortController();
		const result = await api.resource<InboxServerResource>("inbox").archive({ id: "m1" }, { dryRun: true, signal });
		// ADM-PLG-18.1
		expect(call).toHaveBeenCalledTimes(1);
		// ADM-PLG-18.1
		expect(call).toHaveBeenCalledWith({ resource: "inbox", action: "archive" }, { id: "m1" }, { dryRun: true, signal });
		// ADM-PLG-18.2
		expect(result).toEqual({ ok: true, id: "m1" });
	});

	it("ADM-PLG-19 플러그인이 화면 캐시를 새로 고칠 때 지정한 범위만 갱신되고 세션과 다른 범위는 건드리지 않는다", async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData(["entries", "list"], []);
		queryClient.setQueryData(["inbox", "list"], []);
		queryClient.setQueryData(["media", "list"], []);
		queryClient.setQueryData(["session", "current"], { admin: { id: "a1" } });
		const api = createPluginApi(vi.fn<AdminCall>(), queryClient);
		await api.invalidate("entries", ["inbox", "list"], "session", ["session", "current"], "", [] as never);
		// ADM-PLG-19.1
		expect(queryClient.getQueryState(["entries", "list"])?.isInvalidated).toBe(true);
		// ADM-PLG-19.2
		expect(queryClient.getQueryState(["inbox", "list"])?.isInvalidated).toBe(true);
		// ADM-PLG-19.3
		expect(queryClient.getQueryState(["session", "current"])?.isInvalidated).toBe(false);
		// ADM-PLG-19.4
		expect(queryClient.getQueryState(["media", "list"])?.isInvalidated).toBe(false);
	});

	it("ADM-PLG-25 플러그인이 쓰기 작업을 시험 실행하면 결과만 돌려주고 저장된 데이터를 바꾸지 않는다", async () => {
		const memory = createMemoryClient();
		const beforeClone = structuredClone(memory.getSnapshot());
		const api = createPluginApi(memory.call, new QueryClient());
		const created = await api
			.resource<EntriesSubset>("entries")
			.create({ collection: "posts", locale: "ko", fields: { title: "시험 글" } }, { dryRun: true });
		// ADM-PLG-25.1
		expect(created).toMatchObject({ collection: "posts", fields: { title: "시험 글" } });
		// ADM-PLG-25.2
		expect(memory.getSnapshot()).toEqual(beforeClone);
	});

	it("ADM-PLG-21 플러그인은 세션과 관리자 계정 리소스에 접근할 수 없다", () => {
		const call = vi.fn<AdminCall>();
		const api = createPluginApi(call, new QueryClient());
		const errors = ["session", "admin"].map((name) => caughtError(() => api.resource(name)));
		// ADM-PLG-21.1
		expect(errors.map((error) => (error instanceof AdminClientError ? error.code : null))).toEqual([
			"FORBIDDEN",
			"FORBIDDEN",
		]);
		// ADM-PLG-21.2
		expect(call).toHaveBeenCalledTimes(0);
	});

	it("ADM-PLG-22 플러그인은 어떤 연결 방식에서도 같은 모양의 오류를 받고 취소 오류는 그대로 전달된다", async () => {
		const queryClient = new QueryClient();
		const controller = new AbortController();
		const abortReason = new DOMException("중단", "AbortError");
		controller.abort(abortReason);

		const apiOf = (error: unknown) =>
			createPluginApi(async () => {
				throw error;
			}, queryClient);

		const conflict = await apiOf({ code: "CONFLICT", message: "충돌" })
			.resource<InboxServerResource>("inbox")
			.archive({ id: "m1" })
			.catch((error: unknown) => error);
		const unknownCode = await apiOf({ code: "METHOD_NOT_ALLOWED", message: "허용 안 됨" })
			.resource<InboxServerResource>("inbox")
			.archive({ id: "m1" })
			.catch((error: unknown) => error);
		const networkError = await apiOf(new TypeError("Failed to fetch"))
			.resource<InboxServerResource>("inbox")
			.archive({ id: "m1" })
			.catch((error: unknown) => error);
		const aborted = await apiOf(abortReason)
			.resource<InboxServerResource>("inbox")
			.archive({ id: "m1" }, { signal: controller.signal })
			.catch((error: unknown) => error);

		// ADM-PLG-22.1
		expect(conflict instanceof AdminClientError && conflict.code === "CONFLICT").toBe(true);
		// ADM-PLG-22.2
		expect([
			unknownCode instanceof AdminClientError ? unknownCode.code : null,
			networkError instanceof AdminClientError ? networkError.code : null,
		]).toEqual(["INTERNAL_ERROR", "INTERNAL_ERROR"]);
		// ADM-PLG-22.3
		expect(aborted).toBe(abortReason);
	});

	it("ADM-PLG-23 플러그인은 비어 있거나 슬래시·`.`·`..` 같은 잘못된 이름의 작업을 호출할 수 없다", async () => {
		const call = vi.fn<AdminCall>();
		const api = createPluginApi(call, new QueryClient());
		const resourceErrors = ["", ".", "..", "a/b", "__proto__"].map((name) => caughtError(() => api.resource(name)));
		const inbox = api.resource("inbox") as Record<string, () => Promise<unknown>>;
		const actionErrors = await Promise.all(
			["", ".", "..", "a/b"].map((action) => inbox[action]().catch((error: unknown) => error)),
		);
		// ADM-PLG-23.1
		expect(resourceErrors.map((error) => (error instanceof AdminClientError ? error.code : null))).toEqual([
			"BAD_REQUEST",
			"BAD_REQUEST",
			"BAD_REQUEST",
			"BAD_REQUEST",
			"BAD_REQUEST",
		]);
		// ADM-PLG-23.2
		expect(actionErrors.map((error) => (error instanceof AdminClientError ? error.code : null))).toEqual([
			"BAD_REQUEST",
			"BAD_REQUEST",
			"BAD_REQUEST",
			"BAD_REQUEST",
		]);
		// ADM-PLG-23.3
		expect(call).toHaveBeenCalledTimes(0);
	});

	it("ADM-PLG-24 플러그인 리소스 객체에서 Promise나 객체 기본 속성을 읽어도 서버 호출로 이어지지 않는다", () => {
		const call = vi.fn<AdminCall>();
		const api = createPluginApi(call, new QueryClient());
		const proxy = api.resource("inbox") as Record<PropertyKey, unknown>;
		const props: PropertyKey[] = [
			"then",
			"catch",
			"finally",
			"toJSON",
			"toString",
			"valueOf",
			"constructor",
			"__proto__",
			"prototype",
			Symbol.toStringTag,
		];
		// ADM-PLG-24.1
		expect(props.map((prop) => proxy[prop])).toEqual(props.map(() => undefined));
		// ADM-PLG-24.2
		expect(call).toHaveBeenCalledTimes(0);
	});

	it("ADM-PLG-26 플러그인은 읽기 작업을 시험 실행할 수 없다", async () => {
		const memory = createMemoryClient();
		const api = createPluginApi(memory.call, new QueryClient());
		const error = await api
			.resource<EntriesSubset>("entries")
			.list({ collection: "posts" }, { dryRun: true })
			.catch((caught: unknown) => caught);
		// ADM-PLG-26.1
		expect(error instanceof AdminClientError && error.code === "BAD_REQUEST").toBe(true);
	});

	it("회귀: invalidate 첫 요소가 getter여도 세션 쿼리를 무효화하지 못하고 미등록 AdminClientError 코드는 INTERNAL_ERROR로 정규화된다", async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData(["session", "current"], { admin: { id: "a1" } });
		let reads = 0;
		const tricky = [] as unknown[];
		Object.defineProperty(tricky, 0, {
			enumerable: true,
			get: () => (reads++ === 0 ? "entries" : "session"),
		});
		tricky.length = 1;
		const api = createPluginApi(async () => {
			throw new AdminClientError("BOGUS_CODE" as never, "알 수 없는 코드");
		}, queryClient);
		await api.invalidate(tricky as never);
		expect(queryClient.getQueryState(["session", "current"])?.isInvalidated).toBe(false);

		const caught = await api
			.resource<InboxServerResource>("inbox")
			.archive({ id: "m1" })
			.catch((error: unknown) => error);
		expect(caught instanceof AdminClientError && caught.code === "INTERNAL_ERROR").toBe(true);
	});

	it("ADM-PLG-35 AdminPluginApi의 href와 navigate는 안전한 관리자 내부 경로만 현재 라우터 기준으로 변환·이동하고 외부·우회 주소는 차단한다", () => {
		const navigate = vi.fn();
		const hrefOf = (to: string) => (to === "/" ? "/admin" : `/admin${to}`);
		const routed = createPluginApi(vi.fn<AdminCall>(), new QueryClient(), { address: { hrefOf, navigate } });
		const bare = createPluginApi(vi.fn<AdminCall>(), new QueryClient());
		const safe = ["/tools/keys", "/c/posts/1?locale=ko&a=1"];
		const unsafe = [
			"https://evil.example",
			"javascript:alert(1)",
			"//evil.example/x",
			"/\\evil.example",
			"",
			"relative",
			"/tools/keys#top",
			"/tools/../admin",
			"/tools/%2e%2e/keys",
			"/a\nb",
		];
		for (const to of safe) routed.navigate(to, { replace: true });
		// ADM-PLG-35.1
		expect(safe.map(routed.href)).toEqual(["/admin/tools/keys", "/admin/c/posts/1?locale=ko&a=1"]);
		// ADM-PLG-35.1
		expect(navigate.mock.calls).toEqual(safe.map((to) => [to, { replace: true }]));

		navigate.mockClear();
		for (const to of unsafe) routed.navigate(to, { replace: true });
		// ADM-PLG-35.2
		expect(unsafe.filter((to) => routed.href(to) !== "/admin")).toEqual([]);
		// ADM-PLG-35.2
		expect(navigate).not.toHaveBeenCalled();

		// ADM-PLG-35.3
		expect([bare.href("/tools/keys"), ...new Set(unsafe.map(bare.href))]).toEqual(["/tools/keys", "/"]);
		// ADM-PLG-35.3
		expect(() => {
			for (const to of [...safe, ...unsafe]) bare.navigate(to, { replace: true });
		}).not.toThrow();
	});

	it("ADM-PLG-38 플러그인 API의 uploadMedia는 호스트 업로드 경로로 파일을 등록하고 미디어 하위 쿼리 캐시를 모두 무효화한다", async () => {
		const queryClient = new QueryClient();
		const keys = [
			["media", "list"],
			["media", "batches"],
			["session", "current"],
		];
		for (const key of keys) queryClient.setQueryData(key, {});
		const upload = vi.fn<UploadHandler>(async (_file, _options, onRegistered) => {
			onRegistered();
			return uploadedItem;
		});
		const file = pngFile();
		const options = { folderId: "folder-inbox", onProgress: vi.fn(), signal: new AbortController().signal };
		const item = await uploadApi(upload, queryClient).uploadMedia(file, options);
		// ADM-PLG-38.1
		expect([item, upload.mock.calls]).toEqual([uploadedItem, [[file, options, expect.any(Function)]]]);
		// ADM-PLG-38.2
		expect(keys.map((key) => queryClient.getQueryState(key)?.isInvalidated)).toEqual([true, true, false]);
	});

	it("ADM-PLG-40 uploadMedia는 업로드 핸들러가 없으면 거절하고 일반 오류는 정규화한다", async () => {
		const codeOf = async (upload?: UploadHandler) => {
			const error = await uploadApi(upload)
				.uploadMedia(pngFile())
				.catch((caught: unknown) => caught);
			return error instanceof AdminClientError ? error.code : null;
		};
		// ADM-PLG-40.1
		expect(await codeOf()).toBe("NOT_FOUND");
		// ADM-PLG-40.2
		expect(await codeOf(() => Promise.reject(new Error("연결이 끊겼다")))).toBe("INTERNAL_ERROR");
		// ADM-PLG-40.3
		expect(await codeOf(() => Promise.reject(new AdminClientError("BAD_REQUEST", "받지 않는 형식이다")))).toBe(
			"BAD_REQUEST",
		);
	});

	it("ADM-PLG-41 uploadMedia가 취소되면 취소 원인을 원형 그대로 전파하고 취소 뒤 늦게 완료된 등록도 미디어 캐시에 반영한다", async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData(["media", "batches"], {});
		let register = () => {};
		const upload: UploadHandler = (_file, { signal }, onRegistered) =>
			new Promise((_resolve, reject) => {
				register = onRegistered;
				signal?.addEventListener("abort", () => reject(signal.reason));
			});
		const controller = new AbortController();
		const reason = new Error("user-stop");
		const caught = uploadApi(upload, queryClient)
			.uploadMedia(pngFile(), { signal: controller.signal })
			.catch((error: unknown) => error);
		controller.abort(reason);
		// ADM-PLG-41.1
		expect(await caught).toBe(reason);
		register();
		// ADM-PLG-41.2
		expect(queryClient.getQueryState(["media", "batches"])?.isInvalidated).toBe(true);
	});

	it("ADM-PLG-42 AdminPluginApi의 insertBodyBlocks와 openStatusBar는 연결된 핸들러로 위임하고 미연결 시 안전하게 기본 동작한다", () => {
		const blocks = [{ id: "b1", type: "paragraph", content: [{ type: "text" as const, text: "안녕" }] }];
		const insertBodyBlocks = vi.fn(() => true);
		const openStatusBar = vi.fn();
		const connected = createPluginApi(vi.fn<AdminCall>(), new QueryClient(), { insertBodyBlocks, openStatusBar });
		const inserted = connected.insertBodyBlocks(blocks);
		connected.openStatusBar("inbox:references");
		// ADM-PLG-42.1
		expect([inserted, insertBodyBlocks.mock.calls, openStatusBar.mock.calls]).toEqual([
			true,
			[[blocks]],
			[["inbox:references"]],
		]);

		const fallback = createPluginApi(vi.fn<AdminCall>(), new QueryClient());
		// ADM-PLG-42.2
		expect([fallback.insertBodyBlocks(blocks), fallback.openStatusBar("inbox:references")]).toEqual([false, undefined]);
	});
});
