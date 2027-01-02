import type { BlockDefinition } from "@monti-cms/core";
import type { KeyServiceInfo } from "../../data/types.ts";
import { AI_KEY_SERVICES } from "../../fixtures/key-services.ts";
import { type Fixtures, fixturesOf, type Scenario } from "../../fixtures/scenarios.ts";
import { type AdminCall, type AdminCallOptions, type AdminCallTarget, abortReasonOf } from "./call.ts";
import { type AdminClient, AdminClientError, type AdminErrorCode, type AdminOperationKey } from "./client.ts";
import { entries } from "./memory/entries.ts";
import { prepareFixtureVersions } from "./memory/entry-version.ts";
import { folders, mediaHandlers } from "./memory/library.ts";
import { config, keyHandlers, schema, sessionHandlers, templates } from "./memory/site.ts";
import { createFixtureStore, type Handlers, type Step } from "./memory/store.ts";
import { translationStatusHandlers } from "./memory/translation-status.ts";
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

/** 테스트·데모에서 메모리 어댑터에 덧붙이는 플러그인 작업 정의. 작업 종류(`kind`)를 명시한다. */
interface MemoryPluginHandler {
	kind: MemoryOperationKind;
	handle: (state: Fixtures, input: unknown) => Step<unknown>;
}

/** 리소스별 플러그인 핸들러 모음. 기존 코어 리소스에 새 액션을 덧붙일 수 있고 중복 등록은 `CONFLICT`로 거절한다. */
type MemoryPluginHandlers = Record<string, Record<string, MemoryPluginHandler>>;

/** 메모리 작업 키: 코어 작업 키와 플러그인 작업 키(`<리소스>.<액션>`). */
type MemoryOperationKey = AdminOperationKey | (string & {});

export interface MemoryClientOptions {
	scenario?: Scenario;
	/** 개발 서버 여부(`config.dev`). 생략하면 픽스처 기본값(`true`)을 쓴다. */
	dev?: boolean;
	/** 파일 저장소가 있는 사이트인지(`config.storage`). 생략하면 있다. */
	storage?: boolean;
	/** 처음부터 로그인된 상태로 시작할지(기본 `true`). */
	signedIn?: boolean;
	/** 모든 작업 또는 작업별 응답 지연(ms). 0이면 바로 답한다. */
	delayMs?: number | Partial<Record<MemoryOperationKey, number>>;
	/** 이 작업들은 상태를 바꾸지 않고 지정한 오류로 실패한다. */
	failOn?: Partial<Record<MemoryOperationKey, FailRule>>;
	/** 플러그인이 확장하는 리소스·액션 핸들러. */
	pluginHandlers?: MemoryPluginHandlers;
	/** 사이트가 등록한 맞춤 블록 정의. 번역 상태를 갖는 블록을 가른다. */
	blocks?: readonly BlockDefinition[];
	/** 플러그인들이 등록한 키 서비스. 생략하면 AI 플러그인의 5종이다. */
	keyServices?: readonly KeyServiceInfo[];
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

/** 모든 내장 작업의 코어 기준 `kind` 표. 새 코어 작업이 생기면 컴파일 오류로 누락을 막는다. */
const BUILTIN_KINDS: { [R in keyof AdminClient]: { [A in keyof AdminClient[R]]: MemoryOperationKind } } = {
	entries: {
		list: "read",
		get: "read",
		create: "write",
		update: "write",
		publish: "write",
		unpublish: "write",
		duplicate: "write",
		replaceReferences: "write",
		addLocale: "write",
		removeLocale: "write",
		setSourceLocale: "write",
	},
	folders: { list: "read", create: "write", update: "write" },
	media: { startUpload: "effect", create: "write", list: "read", get: "read", update: "write" },
	trash: { move: "write", list: "read", get: "read", restore: "write", delete: "write" },
	schema: { get: "read", update: "write" },
	config: { get: "read", update: "write" },
	keys: { list: "read", services: "read", create: "write", update: "write", delete: "write", check: "read" },
	templates: { list: "read", get: "read", create: "write", update: "write", delete: "write" },
	translationStatus: { get: "read", list: "read", update: "write" },
	session: { get: "read", create: "write", delete: "write" },
};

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
		const kinds = BUILTIN_KINDS[resource as keyof AdminClient] as Record<string, MemoryOperationKind>;
		const map = new Map<string, RegisteredHandler>();
		for (const [action, handle] of Object.entries(actions as Record<string, AnyHandler>)) {
			map.set(action, { kind: kinds[action], handle });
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
			map.set(action, { kind: entry.kind, handle: entry.handle });
		}
	}
	return registry;
}

export function createMemoryClient(options: MemoryClientOptions = {}): MemoryClient {
	const initial = structuredClone(fixturesOf(options.scenario ?? "default"));
	if (options.dev !== undefined) initial.dev = options.dev;
	if (options.storage !== undefined) initial.storage = options.storage;
	const store = createFixtureStore(prepareFixtureVersions(initial));
	const builtin: { [R in keyof AdminClient]: Handlers<R> } = {
		entries,
		folders,
		media: mediaHandlers(new Map()),
		trash,
		schema,
		config,
		keys: keyHandlers(options.keyServices ?? AI_KEY_SERVICES),
		templates,
		translationStatus: translationStatusHandlers(options.blocks),
		session: sessionHandlers(options.signedIn),
	};
	const registry = buildRegistry(builtin, options.pluginHandlers);

	const call: AdminCall = async (
		{ resource, action }: AdminCallTarget,
		input?: unknown,
		callOptions?: AdminCallOptions,
	) => {
		const dryRun = callOptions?.dryRun === true;
		const signal = callOptions?.signal;
		const registered = registry.get(resource)?.get(action);
		if (registered === undefined) throw new AdminClientError("NOT_FOUND", `알 수 없는 작업이다: ${resource}.${action}`);
		if (dryRun && registered.kind !== "write") {
			throw new AdminClientError("BAD_REQUEST", `쓰기 작업만 시험 실행할 수 있다: ${resource}.${action}`);
		}
		if (signal?.aborted) throw abortReasonOf(signal);
		const key = `${resource}.${action}`;
		const ms = delayOf(options.delayMs, key);
		if (ms > 0) await wait(ms, signal);
		if (signal?.aborted) throw abortReasonOf(signal);
		const failure = resolveFailure(options.failOn, key, input);
		if (failure instanceof AdminClientError) throw failure;
		if (failure !== undefined) throw new AdminClientError(failure, `${key} 작업을 일부러 실패시켰다`);
		if (signal?.aborted) throw abortReasonOf(signal);
		const snapshot = dryRun ? structuredClone(store.getSnapshot()) : store.getSnapshot();
		const step = registered.handle(snapshot, input);
		const out = toJsonValue(step.out);
		if (signal?.aborted) throw abortReasonOf(signal);
		if (!dryRun) {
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
	return {
		...client,
		call,
		getSnapshot: store.getSnapshot,
		updateSnapshot: (change) =>
			store.update((previous) => {
				const next = change(previous);
				return next === previous ? previous : prepareFixtureVersions(next, previous);
			}),
		subscribe: store.subscribe,
	};
}
