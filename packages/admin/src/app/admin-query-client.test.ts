import { isCancelledError, type QueryClient, type QueryOptions } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { AdminClientError, type AdminErrorCode } from "../shared/api/client.ts";
import { createHttpAdminClient } from "../shared/api/http-client.ts";
import { createMemoryClient } from "../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../shared/api/provider.tsx";

const failed = (code: AdminErrorCode = "INTERNAL_ERROR", status = 500, message: string = code) =>
	Response.json({ error: { code, message } }, { status });
const success = { name: "복구한 사이트" };
const resultOf = <T>(work: Promise<T>) =>
	work.then(
		(data) => ({ data }),
		(error: unknown) => ({ error }),
	);

/** 실제 HTTP 어댑터의 요청 시각과 결과를 기록한다. TanStack Query의 타이머만 진행하며 응답 자체는 Fetch API의 Response를 쓴다. */
function httpRead(reply: (attempt: number) => Response, cache = createAdminQueryClient("http")) {
	const start = Date.now();
	const attempts: number[] = [];
	const client = createHttpAdminClient({
		fetch: async () => {
			attempts.push(Date.now() - start);
			return reply(attempts.length);
		},
	});
	const options = { queryKey: ["config", "get"], queryFn: () => client.config.get({}) };
	return { cache, client, attempts, options };
}

async function finish<T>(cache: QueryClient, work: Promise<T>) {
	const outcome = resultOf(work);
	await vi.advanceTimersByTimeAsync(10_000);
	const result = await outcome;
	cache.clear();
	return result;
}

async function read(reply: (attempt: number) => Response, override: Pick<QueryOptions, "retry" | "retryDelay"> = {}) {
	const { cache, attempts, options } = httpRead(reply);
	return { attempts, result: await finish(cache, cache.fetchQuery({ ...options, ...override })) };
}

it("ADM-APP-80 관리자 조회 캐시는 일시 실패한 읽기만 제한적으로 다시 시도한다", async () => {
	vi.useFakeTimers();
	try {
		const recovered = [
			await read((attempt) => (attempt === 1 ? failed("INTERNAL_ERROR", 503) : Response.json(success))),
			await read((attempt) => {
				if (attempt === 1) throw new TypeError("네트워크 끊김");
				return Response.json(success);
			}),
		];
		const persistent = await read((attempt) => failed("INTERNAL_ERROR", 500, attempt === 1 ? "처음" : "계속 실패"));
		const domainErrors = [
			["BAD_REQUEST", 400],
			["UNAUTHORIZED", 401],
			["FORBIDDEN", 403],
			["NOT_FOUND", 404],
			["CONFLICT", 409],
		] as const;
		const rejected = [];
		for (const [code, status] of domainErrors) {
			const { attempts, result } = await read(() => failed(code, status));
			rejected.push({
				attempts,
				code: "error" in result && result.error instanceof AdminClientError ? result.error.code : null,
			});
		}
		const abort = new DOMException("취소", "AbortError");
		const aborted = await read(() => {
			throw abort;
		});
		const raw = new Error("정규화하지 않은 오류");
		const rawCache = createAdminQueryClient("http");
		let rawCalls = 0;
		const rawResult = await finish(
			rawCache,
			rawCache.fetchQuery({
				queryKey: ["raw"],
				queryFn: async () => {
					rawCalls++;
					throw raw;
				},
			}),
		);
		const cancel = httpRead(() => failed());
		const cancelling = resultOf(cancel.cache.fetchQuery(cancel.options));
		await vi.advanceTimersByTimeAsync(0);
		const failureCount = cancel.cache.getQueryState(cancel.options.queryKey)?.fetchFailureCount;
		await cancel.cache.cancelQueries({ queryKey: cancel.options.queryKey });
		await vi.advanceTimersByTimeAsync(1500);
		const cancelled = await cancelling;
		const cancelledIdle = cancel.cache.getQueryState(cancel.options.queryKey)?.fetchStatus;
		cancel.cache.clear();

		const overrides = [];
		const retryCounts: number[] = [];
		for (const retry of [
			false,
			2,
			(count: number) => {
				retryCounts.push(count);
				return count < 2;
			},
		] as const) {
			const { attempts, result } = await read(() => failed("FORBIDDEN", 403), { retry });
			overrides.push({
				attempts,
				code: "error" in result && result.error instanceof AdminClientError ? result.error.code : null,
			});
		}
		const noReadRetry = await read(() => failed(), { retry: false });

		let memoryCalls = 0;
		const memoryCache = createAdminQueryClient();
		const memory = createMemoryClient({
			failOn: {
				"config.get": () => {
					memoryCalls++;
					return "INTERNAL_ERROR";
				},
			},
		});
		const memoryResult = await finish(
			memoryCache,
			memoryCache.fetchQuery({ queryKey: ["config", "get"], queryFn: () => memory.config.get({}) }),
		);
		const mutation = httpRead(() => failed());
		const mutationResult = await finish(
			mutation.cache,
			mutation.cache
				.getMutationCache()
				.build(mutation.cache, {
					mutationFn: () => mutation.client.config.update({ name: "수정" }),
				})
				.execute(undefined),
		);
		const directWrite = httpRead(() => failed());
		const directWriteResult = await finish(directWrite.cache, directWrite.client.config.update({ name: "수정" }));
		const directRead = httpRead(() => failed());
		const directReadResult = await finish(directRead.cache, directRead.client.config.get({}));

		// ADM-APP-80.1
		expect(recovered).toEqual(Array.from({ length: 2 }, () => ({ attempts: [0, 1000], result: { data: success } })));
		// ADM-APP-80.2
		expect(persistent).toEqual({
			attempts: [0, 1000],
			result: { error: expect.objectContaining({ code: "INTERNAL_ERROR", message: "계속 실패" }) },
		});
		// ADM-APP-80.3
		expect({
			rejected,
			aborted: aborted.attempts,
			abortKept: "error" in aborted.result && aborted.result.error === abort,
			rawCalls,
			rawKept: "error" in rawResult && rawResult.error === raw,
			cancellation: {
				attempts: cancel.attempts,
				before: failureCount,
				idle: cancelledIdle,
				cancelled: "error" in cancelled && isCancelledError(cancelled.error),
			},
		}).toEqual({
			rejected: domainErrors.map(([code]) => ({ attempts: [0], code })),
			aborted: [0],
			abortKept: true,
			rawCalls: 1,
			rawKept: true,
			cancellation: { attempts: [0], before: 1, idle: "idle", cancelled: true },
		});
		// ADM-APP-80.4
		expect({ overrides, retryCounts, noReadRetry }).toEqual({
			overrides: [[0], [0, 1000, 3000], [0, 1000, 3000]].map((attempts) => ({ attempts, code: "FORBIDDEN" })),
			retryCounts: [0, 1, 2],
			noReadRetry: { attempts: [0], result: { error: expect.objectContaining({ code: "INTERNAL_ERROR" }) } },
		});
		// ADM-APP-80.5
		expect({
			memoryCalls,
			memoryResult,
			mutation: [mutation.attempts, mutationResult],
			directWrite: [directWrite.attempts, directWriteResult],
			directRead: [directRead.attempts, directReadResult],
		}).toEqual({
			memoryCalls: 1,
			memoryResult: { error: expect.objectContaining({ code: "INTERNAL_ERROR" }) },
			mutation: [[0], { error: expect.objectContaining({ code: "INTERNAL_ERROR" }) }],
			directWrite: [[0], { error: expect.objectContaining({ code: "INTERNAL_ERROR" }) }],
			directRead: [[0], { error: expect.objectContaining({ code: "INTERNAL_ERROR" }) }],
		});
	} finally {
		vi.useRealTimers();
	}
});
