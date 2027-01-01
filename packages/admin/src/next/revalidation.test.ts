import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMonti } from "./__test__/fake-monti.ts";
import { attachNextRevalidation, refreshSite } from "./revalidation.ts";

const next = vi.hoisted(() => ({ revalidatePath: vi.fn(), after: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: next.revalidatePath }));
vi.mock("next/server", () => ({ after: next.after }));

beforeEach(() => {
	vi.resetAllMocks();
});

afterEach(() => {
	vi.useRealTimers();
});

/** `after`에 하나 예약된 콜백을, 응답을 보낸 뒤의 Next처럼 실행한다. */
const runAfter = async (): Promise<void> => next.after.mock.calls[0]?.[0]();

/** 인박스가 내는 쓰기 이벤트 다섯. */
const INBOX_EVENTS = ["create", "update", "delete", "promote", "fetchLink"].map((action) => ({
	operation: `inbox.${action}`,
	input: { id: "i-1" },
	output: { id: "i-1" },
}));

/** 요청 컨텍스트 밖에서 부른 `after`. */
function outsideRequest(): never {
	throw new Error("`after` was called outside a request scope.");
}

describe("캐시 재검증 핵심 요구사항", () => {
	it("ADM-NXT-42 사이트 전체 재검증을 호출하면 즉시 한 번 재검증하고 정착 시간 뒤에 한 번 더 재검증한다", async () => {
		vi.useFakeTimers();
		refreshSite({ settleMs: 2000 });
		// ADM-NXT-42.1
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
		// ADM-NXT-42.2
		expect(next.after).toHaveBeenCalledOnce();
		const settled = runAfter();
		await vi.advanceTimersByTimeAsync(1999);
		// ADM-NXT-42.3
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
		await vi.advanceTimersByTimeAsync(1);
		await settled;
		// ADM-NXT-42.4
		expect(next.revalidatePath.mock.calls).toEqual([
			["/", "layout"],
			["/", "layout"],
		]);
	});

	it("ADM-NXT-43 글 발행처럼 공개 화면이 바뀌는 쓰기 이벤트가 오면 사이트 캐시를 재검증한다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		void emit({ operation: "entries.publish", input: { id: "e-1" }, output: { id: "e-1" } });
		// ADM-NXT-43.1
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
	});

	it("ADM-NXT-44 여러 글의 폴더를 옮기는 수정 이벤트가 오면 사이트 캐시를 재검증한다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		void emit({ operation: "entries.update", input: { ids: ["e-1"], folder_id: "f-1" }, output: [] });
		// ADM-NXT-44.1
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
	});

	it("ADM-NXT-45 글 하나를 최상위 폴더로 옮기는 수정 이벤트가 와도 사이트 캐시를 재검증한다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		void emit({ operation: "entries.update", input: { id: "e-1", folder_id: null }, output: { id: "e-1" } });
		// ADM-NXT-45.1
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
	});

	it("ADM-NXT-46 커스텀 재검증 함수를 지정하면 응답 이후 작업 안에서 이벤트를 전달한다", async () => {
		const { monti, emit } = fakeMonti();
		const refresh = vi.fn();
		attachNextRevalidation(monti, { refresh });
		const event = { operation: "entries.publish", input: { id: "e-1" }, output: { id: "e-1" } };
		await emit(event);
		// ADM-NXT-46.1
		expect(next.revalidatePath).not.toHaveBeenCalled();
		// ADM-NXT-46.2
		expect(refresh).not.toHaveBeenCalled();
		await runAfter();
		// ADM-NXT-46.3
		expect(refresh.mock.calls).toEqual([[event]]);
	});

	it("ADM-NXT-47 커스텀 재검증 함수에는 기본 제외 목록에 있는 폴더 변경 이벤트도 필터 없이 전달한다", async () => {
		const { monti, emit } = fakeMonti();
		const refresh = vi.fn();
		attachNextRevalidation(monti, { refresh });
		const event = { operation: "folders.update", input: { id: "f-1", name: "새 폴더" }, output: { id: "f-1" } };
		await emit(event);
		await runAfter();
		// ADM-NXT-47.1
		expect(refresh.mock.calls).toEqual([[event]]);
	});

	it("ADM-NXT-48 테스트용 플러그인의 쓰기 이벤트가 와도 기본적으로 사이트 캐시를 재검증한다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		await emit({ operation: "plugin.publishHook", input: {}, output: {} });
		// ADM-NXT-48.1
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
	});

	it("ADM-NXT-49 캐시 재검증 구독을 해제하면 이후 쓰기 이벤트에는 반응하지 않는다", async () => {
		const { monti, emit } = fakeMonti();
		const unsubscribe = attachNextRevalidation(monti);
		unsubscribe();
		await emit({ operation: "entries.publish", input: {}, output: {} });
		// ADM-NXT-49.1
		expect(next.revalidatePath).not.toHaveBeenCalled();
	});
});

describe("캐시 재검증 경계 · 방어 검증", () => {
	it("ADM-NXT-50 폴더 이동 없이 초안 내용만 바꾸는 글 수정 이벤트는 캐시를 재검증하지 않는다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		await emit({ operation: "entries.update", input: { id: "e-1", fields: { title: "초안" } }, output: { id: "e-1" } });
		// ADM-NXT-50.1
		expect(next.revalidatePath).not.toHaveBeenCalled();
		// ADM-NXT-50.2
		expect(next.after).not.toHaveBeenCalled();
	});

	it("ADM-NXT-51 기본 재검증 모드에서는 폴더 수정 이벤트가 와도 캐시를 재검증하지 않는다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		await emit({ operation: "folders.update", input: { id: "f-1", name: "새 폴더" }, output: { id: "f-1" } });
		// ADM-NXT-51.1
		expect(next.revalidatePath).not.toHaveBeenCalled();
		// ADM-NXT-51.2
		expect(next.after).not.toHaveBeenCalled();
	});

	it("ADM-NXT-52 기본 재검증 모드에서는 API 키 삭제 이벤트가 와도 캐시를 재검증하지 않는다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		await emit({ operation: "keys.delete", input: { id: "k-1" }, output: undefined });
		// ADM-NXT-52.1
		expect(next.revalidatePath).not.toHaveBeenCalled();
		// ADM-NXT-52.2
		expect(next.after).not.toHaveBeenCalled();
	});

	it("ADM-NXT-79 기본 재검증 모드에서는 인박스 작업 5종 이벤트가 와도 캐시를 재검증하지 않는다", async () => {
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti);
		for (const event of INBOX_EVENTS) await emit(event);
		// ADM-NXT-79.1
		expect(next.revalidatePath).not.toHaveBeenCalled();
		// ADM-NXT-79.2
		expect(next.after).not.toHaveBeenCalled();
	});

	it("ADM-NXT-80 커스텀 재검증 함수에는 기본 제외 목록에 있는 인박스 작업 5종 이벤트도 필터 없이 전달된다", async () => {
		const { monti, emit } = fakeMonti();
		const refresh = vi.fn();
		attachNextRevalidation(monti, { refresh });
		for (const event of INBOX_EVENTS) await emit(event);
		for (const [scheduled] of next.after.mock.calls) await scheduled();
		// ADM-NXT-80.1
		expect(next.revalidatePath).not.toHaveBeenCalled();
		// ADM-NXT-80.2
		expect(refresh.mock.calls).toEqual(INBOX_EVENTS.map((event) => [event]));
	});

	it("ADM-NXT-53 정착 지연을 0으로 주면 추가 예약을 건너뛰고 즉시 재검증만 실행한다", () => {
		refreshSite({ settleMs: 0 });
		// ADM-NXT-53.1
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
		// ADM-NXT-53.2
		expect(next.after).not.toHaveBeenCalled();
	});

	it("ADM-NXT-54 정착 지연에 음수를 주면 즉시 거절한다", () => {
		// ADM-NXT-54.1
		expect(() => refreshSite({ settleMs: -1 })).toThrow("잘못된 settleMs");
		// ADM-NXT-54.2
		expect(next.revalidatePath).not.toHaveBeenCalled();
	});

	it("ADM-NXT-55 정착 지연에 유한하지 않은 숫자를 주면 즉시 거절한다", () => {
		// ADM-NXT-55.1
		expect(() => refreshSite({ settleMs: Number.NaN })).toThrow("잘못된 settleMs");
		// ADM-NXT-55.2
		expect(next.revalidatePath).not.toHaveBeenCalled();
	});

	it("ADM-NXT-56 정착 지연에 무한대를 주면 즉시 거절한다", () => {
		// ADM-NXT-56.1
		expect(() => refreshSite({ settleMs: Number.POSITIVE_INFINITY })).toThrow("잘못된 settleMs");
		// ADM-NXT-56.2
		expect(next.revalidatePath).not.toHaveBeenCalled();
	});

	it("ADM-NXT-57 요청 컨텍스트 밖에서 after 예약이 실패해도 즉시 재검증을 유지하고 예외를 던지지 않는다", () => {
		next.after.mockImplementation(outsideRequest);
		// ADM-NXT-57.1
		expect(() => refreshSite()).not.toThrow();
		// ADM-NXT-57.2
		expect(next.revalidatePath.mock.calls).toEqual([["/", "layout"]]);
	});

	it("ADM-NXT-58 요청 컨텍스트 밖에서 기본 재검증 자체가 실패해도 오류 콜백으로 알리고 이벤트 흐름을 깨뜨리지 않는다", async () => {
		const failure = new Error("요청 컨텍스트가 없다");
		next.revalidatePath.mockImplementation(() => {
			throw failure;
		});
		next.after.mockImplementation(outsideRequest);
		const onError = vi.fn();
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti, { onError });
		const event = { operation: "entries.publish", input: {}, output: {} };
		const handled = emit(event);
		// ADM-NXT-58.1
		expect(onError.mock.calls).toEqual([[failure, event]]);
		// ADM-NXT-58.2
		await expect(handled).resolves.toEqual([undefined]);
	});

	it("ADM-NXT-59 지연 정착 재검증이 실패해도 오류 콜백으로 알리고 처리되지 않은 거부를 남기지 않는다", async () => {
		vi.useFakeTimers();
		const failure = new Error("두 번째 재검증 실패");
		next.revalidatePath
			.mockImplementationOnce(() => {})
			.mockImplementationOnce(() => {
				throw failure;
			});
		const onError = vi.fn();
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti, { settleMs: 2000, onError });
		const event = { operation: "entries.publish", input: {}, output: {} };
		await emit(event);
		const settled = runAfter();
		await vi.advanceTimersByTimeAsync(2000);
		// ADM-NXT-59.1
		expect(onError.mock.calls).toEqual([[failure, event]]);
		// ADM-NXT-59.2
		await expect(settled).resolves.toBeUndefined();
	});

	it("ADM-NXT-60 요청 컨텍스트 밖에서 커스텀 재검증이 실행되면 after 없이 바로 함수를 호출한다", async () => {
		next.after.mockImplementation(outsideRequest);
		const refresh = vi.fn();
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti, { refresh });
		const event = { operation: "entries.publish", input: {}, output: {} };
		await emit(event);
		// ADM-NXT-60.1
		expect(refresh.mock.calls).toEqual([[event]]);
	});

	it("ADM-NXT-61 커스텀 재검증과 비동기 오류 콜백이 모두 실패해도 이벤트 구독 흐름을 깨뜨리지 않는다", async () => {
		const failure = new Error("재검증 실패");
		const onError = vi.fn(() => Promise.reject(new Error("알림 실패")));
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti, {
			refresh: () => {
				throw failure;
			},
			onError,
		});
		const event = { operation: "entries.publish", input: {}, output: {} };
		const handled = emit(event);
		const finished = runAfter();
		await Promise.allSettled([handled, finished]);
		// ADM-NXT-61.1
		expect(onError.mock.calls).toEqual([[failure, event]]);
		// ADM-NXT-61.2
		await expect(Promise.all([handled, finished])).resolves.toEqual([[undefined], undefined]);
	});

	it("ADM-NXT-62 커스텀 재검증 실패 뒤 오류 콜백이 동기 예외를 던져도 이벤트 구독 흐름을 깨뜨리지 않는다", async () => {
		const failure = new Error("재검증 실패");
		const onError = vi.fn(() => {
			throw new Error("알림 실패");
		});
		const { monti, emit } = fakeMonti();
		attachNextRevalidation(monti, {
			refresh: () => {
				throw failure;
			},
			onError,
		});
		const event = { operation: "entries.publish", input: {}, output: {} };
		const handled = emit(event);
		const finished = runAfter();
		await Promise.allSettled([handled, finished]);
		// ADM-NXT-62.1
		expect(onError.mock.calls).toEqual([[failure, event]]);
		// ADM-NXT-62.2
		await expect(Promise.all([handled, finished])).resolves.toEqual([[undefined], undefined]);
	});
});
