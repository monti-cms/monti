import { type Fixtures, fixturesOf, type Scenario } from "../../fixtures/scenarios.ts";
import type { AdminCall, AdminCallOptions, AdminCallTarget } from "./call.ts";
import { type AdminClient, AdminClientError, type AdminErrorCode, type AdminOperationKey } from "./client.ts";
import { entries } from "./memory/entries.ts";
import { folders, mediaHandlers } from "./memory/library.ts";
import { config, keys, schema, sessionHandlers, templates } from "./memory/site.ts";
import { createFixtureStore, type Handlers, type Step } from "./memory/store.ts";
import { translationStatus } from "./memory/translation-status.ts";
import { trash } from "./memory/trash.ts";
import type { UploadTransport } from "./upload-transport.ts";

// 서버 없이 화면을 돌리는 메모리 어댑터: 고른 시나리오의 픽스처를 한 벌 복사해 쥐고, `AdminCall`과 `AdminClient`의 작업을
// 그 위에서 푼다. 시나리오의 원본(`fixturesOf`)은 고치지 않는다. 응답 지연(`delayMs`), 일부러 낼 오류(`failOn`),
// 플러그인 작업(`pluginHandlers`)을 고를 수 있다.

/** 작업 실패 설정: 고정 오류 코드·객체이거나, 입력을 보고 호출마다 실패 여부를 결정하는 함수. */
type FailRule = AdminErrorCode | AdminClientError | ((input: unknown) => AdminErrorCode | AdminClientError | undefined);

/** 작업 종류: `dryRun`은 `"write"`에만 허용된다(HTTP `parseInput` 규약과 일치). */
type MemoryOperationKind = "read" | "write" | "effect";

type AnyHandler = (state: Fixtures, ...args: unknown[]) => Step<unknown>;

/** 테스트·데모에서 메모리 어댑터에 덧붙이는 플러그인 작업 정의. */
type MemoryPluginHandler =
	| ((state: Fixtures, input: unknown) => Step<unknown>)
	| { kind?: MemoryOperationKind; handle: (state: Fixtures, input: unknown) => Step<unknown> };

/** 리소스별 플러그인 핸들러 모음. 기존 코어 리소스에 새 액션을 덧붙일 수 있고 중복 등록은 `CONFLICT`로 거절한다. */
type MemoryPluginHandlers = Record<string, Record<string, MemoryPluginHandler>>;

/** 메모리 작업 키: 코어 작업 키와 플러그인 작업 키(`<리소스>.<액션>`). */
type MemoryOperationKey = AdminOperationKey | (string & {});

export interface MemoryClientOptions {
	scenario?: Scenario;
	/** 처음부터 로그인된 상태로 시작할지(기본 `true`). */
	signedIn?: boolean;
	/** 모든 작업 또는 작업별 응답 지연(ms). 0이면 바로 답한다. */
	delayMs?: number | Partial<Record<MemoryOperationKey, number>>;
	/** 이 작업들은 상태를 바꾸지 않고 지정한 오류로 실패한다. */
	failOn?: Partial<Record<MemoryOperationKey, FailRule>>;
	/** 플러그인이 확장하는 리소스·액션 핸들러. */
	pluginHandlers?: MemoryPluginHandlers;
}

/** 메모리 클라이언트: `AdminClient` 구현, 통합 `AdminCall`, 메모리 저장소 스냅샷 조회/구독 도우미. */
export type MemoryClient = AdminClient & {
	call: AdminCall;
	getSnapshot: () => Fixtures;
	updateSnapshot: (change: (prev: Fixtures) => Fixtures) => void;
	subscribe: (listener: () => void) => () => void;
};

/** 데모: 보낼 곳이 없으므로 바로 끝낸다. */
export const memoryTransport: UploadTransport = async (_ticket, _file, onProgress) => {
	onProgress?.(100);
};

interface RegisteredHandler {
	kind: MemoryOperationKind;
	handle: AnyHandler;
}

const READ_OPERATIONS = new Set([
	"entries.list",
	"entries.get",
	"folders.list",
	"media.list",
	"media.get",
	"trash.list",
	"trash.get",
	"schema.get",
	"config.get",
	"keys.list",
	"templates.list",
	"templates.get",
	"translationStatus.list",
	"translationStatus.get",
	"session.get",
]);

const EFFECT_OPERATIONS = new Set(["media.startUpload"]);

function builtinKindOf(resource: string, action: string): MemoryOperationKind {
	const key = `${resource}.${action}`;
	if (READ_OPERATIONS.has(key)) return "read";
	if (EFFECT_OPERATIONS.has(key)) return "effect";
	return "write";
}

function isTracked(target: unknown, originals: unknown[], holders: unknown[]): boolean {
	return target !== null && typeof target === "object" && (originals.includes(target) || holders.includes(target));
}

/** HTTP `safeJson`과 같은 규칙으로 `Date` · `bigint`를 문자열로 바꾸고 순환 참조를 끊은 JSON 복사본을 만든다. */
function toJsonValue(value: unknown): unknown {
	if (value === undefined) return undefined;
	const holders: unknown[] = [];
	const originals: unknown[] = [];
	const serialized = JSON.stringify(value, function replace(this: Record<string, unknown>, key: string, next: unknown) {
		const depth = holders.lastIndexOf(this) + 1;
		holders.length = depth;
		originals.length = depth;
		const original = this[key];
		if (isTracked(original, originals, holders) || isTracked(next, originals, holders)) return undefined;
		const safe = typeof next === "bigint" ? next.toString() : next;
		holders.push(safe);
		originals.push(original);
		return safe;
	});
	return serialized === undefined ? undefined : JSON.parse(serialized);
}

function abortReasonOf(signal: AbortSignal): unknown {
	return signal.reason ?? new DOMException("요청이 취소됐다", "AbortError");
}

/** 네트워크 지연 흉내. 대기 중 `signal`이 취소되면 타이머를 정리하고 즉시 취소 오류로 거절한다. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise<void>((resolve, reject) => {
		if (signal?.aborted) {
			reject(abortReasonOf(signal));
			return;
		}
		const onAbort = () => {
			clearTimeout(timer);
			reject(abortReasonOf(signal as AbortSignal));
		};
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", onAbort);
			resolve();
		}, ms);
		signal?.addEventListener("abort", onAbort, { once: true });
	});
}

function delayOf(delayMs: MemoryClientOptions["delayMs"], key: string): number {
	if (typeof delayMs === "number") return delayMs;
	if (delayMs === undefined || !Object.hasOwn(delayMs, key)) return 0;
	return delayMs[key] ?? 0;
}

function resolveFailure(failOn: MemoryClientOptions["failOn"], key: string, input: unknown) {
	if (failOn === undefined || !Object.hasOwn(failOn, key)) return undefined;
	const rule = failOn[key];
	return typeof rule === "function" ? rule(input) : rule;
}

function buildRegistry(
	builtin: { [R in keyof AdminClient]: Handlers<R> },
	pluginHandlers?: MemoryPluginHandlers,
): Map<string, Map<string, RegisteredHandler>> {
	const registry = new Map<string, Map<string, RegisteredHandler>>();
	for (const [resource, actions] of Object.entries(builtin)) {
		const map = new Map<string, RegisteredHandler>();
		for (const [action, handle] of Object.entries(actions as Record<string, AnyHandler>)) {
			map.set(action, { kind: builtinKindOf(resource, action), handle });
		}
		registry.set(resource, map);
	}
	if (pluginHandlers === undefined) return registry;
	for (const [resource, actions] of Object.entries(pluginHandlers)) {
		let map = registry.get(resource);
		if (map === undefined) {
			map = new Map();
			registry.set(resource, map);
		}
		for (const [action, entry] of Object.entries(actions)) {
			if (map.has(action)) {
				throw new AdminClientError("CONFLICT", `이미 등록된 작업이다: ${resource}.${action}`);
			}
			const handle = typeof entry === "function" ? entry : entry.handle;
			const defaultKind: MemoryOperationKind = action === "list" || action === "get" ? "read" : "write";
			const kind = typeof entry === "function" ? defaultKind : (entry.kind ?? defaultKind);
			map.set(action, { kind, handle });
		}
	}
	return registry;
}

export function createMemoryClient(options: MemoryClientOptions = {}): MemoryClient {
	const store = createFixtureStore(structuredClone(fixturesOf(options.scenario ?? "default")));
	const builtin: { [R in keyof AdminClient]: Handlers<R> } = {
		entries,
		folders,
		media: mediaHandlers(new Map()),
		trash,
		schema,
		config,
		keys,
		templates,
		translationStatus,
		session: sessionHandlers(options.signedIn),
	};
	const registry = buildRegistry(builtin, options.pluginHandlers);

	const call: AdminCall = async (
		{ resource, action }: AdminCallTarget,
		input?: unknown,
		callOptions?: AdminCallOptions,
	) => {
		const registered = registry.get(resource)?.get(action);
		if (registered === undefined) throw new AdminClientError("NOT_FOUND", `알 수 없는 작업이다: ${resource}.${action}`);
		if (callOptions?.dryRun === true && registered.kind !== "write") {
			throw new AdminClientError("BAD_REQUEST", `쓰기 작업만 시험 실행할 수 있다: ${resource}.${action}`);
		}
		const signal = callOptions?.signal;
		if (signal?.aborted) throw abortReasonOf(signal);
		const key = `${resource}.${action}`;
		const ms = delayOf(options.delayMs, key);
		if (ms > 0) await wait(ms, signal);
		if (signal?.aborted) throw abortReasonOf(signal);
		const failure = resolveFailure(options.failOn, key, input);
		if (failure instanceof AdminClientError) throw failure;
		if (failure !== undefined) throw new AdminClientError(failure, `${key} 작업을 일부러 실패시켰다`);
		const step = registered.handle(store.getSnapshot(), input);
		const out = toJsonValue(step.out);
		if (!callOptions?.dryRun) {
			step.commit?.();
			if (step.next !== undefined) store.update(() => step.next as Fixtures);
		}
		return out;
	};

	const client = Object.fromEntries(
		Object.entries(builtin).map(([resource, actions]) => [
			resource,
			Object.fromEntries(
				Object.keys(actions as Record<string, AnyHandler>).map((action) => [
					action,
					(input?: unknown, callOptions?: AdminCallOptions) => call({ resource, action }, input, callOptions),
				]),
			),
		]),
	) as unknown as AdminClient;
	return { ...client, call, getSnapshot: store.getSnapshot, updateSnapshot: store.update, subscribe: store.subscribe };
}
