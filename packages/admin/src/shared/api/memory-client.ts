import { type Fixtures, fixturesOf, type Scenario } from "../../fixtures/scenarios.ts";
import { type AdminClient, AdminClientError, type AdminErrorCode, type AdminOperationKey } from "./client.ts";
import { entries } from "./memory/entries.ts";
import { folders, mediaHandlers, trash } from "./memory/library.ts";
import { config, keys, schema, sessionHandlers, templates, translationStatus } from "./memory/site.ts";
import { createFixtureStore, type Handlers, type Step } from "./memory/store.ts";

// 서버 없이 화면을 돌리는 메모리 어댑터: 고른 시나리오의 픽스처를 한 벌 복사해 쥐고, `AdminClient`의 작업을 그 위에서 푼다.
// 시나리오의 원본(`fixturesOf`)은 고치지 않는다. 응답 지연(`delayMs`)과 일부러 낼 오류(`failOn`)를 고를 수 있다.

export interface MemoryClientOptions {
	scenario?: Scenario;
	/** 모든 작업의 응답을 이만큼(ms) 늦춘다. 0이면 바로 답한다. */
	delayMs?: number;
	/** 이 작업들은 상태를 바꾸지 않고 이 오류로 실패한다. 코드만 주면 그 코드의 `AdminClientError`다. */
	failOn?: Partial<Record<AdminOperationKey, AdminErrorCode | AdminClientError>>;
}

/**
 * 메모리 클라이언트: `AdminClient`와, 아직 옮기지 않은 화면(`src/screens/*`)이 픽스처를 직접 읽고 고치는 임시 다리.
 * 다리(`getSnapshot` · `updateSnapshot` · `subscribe`)는 화면을 쿼리로 옮기는 Slice 2-B에서 없앤다.
 */
export type MemoryClient = AdminClient & {
	getSnapshot: () => Fixtures;
	updateSnapshot: (change: (prev: Fixtures) => Fixtures) => void;
	subscribe: (listener: () => void) => () => void;
};

type AnyHandler = (state: Fixtures, ...args: unknown[]) => Step<unknown>;

/** 네트워크 지연 흉내. */
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createMemoryClient(options: MemoryClientOptions = {}): MemoryClient {
	const store = createFixtureStore(structuredClone(fixturesOf(options.scenario ?? "default")));
	const resources: { [R in keyof AdminClient]: Handlers<R> } = {
		entries,
		folders,
		media: mediaHandlers(new Map()),
		trash,
		schema,
		config,
		keys,
		templates,
		translationStatus,
		session: sessionHandlers(),
	};
	const run = async (key: AdminOperationKey, handler: AnyHandler, args: unknown[]) => {
		if ((options.delayMs ?? 0) > 0) await wait(options.delayMs ?? 0);
		const failure = options.failOn?.[key];
		if (failure instanceof AdminClientError) throw failure;
		if (failure !== undefined) throw new AdminClientError(failure, `${key} 작업을 일부러 실패시켰다`);
		const step = handler(store.getSnapshot(), ...args);
		const next = step.next;
		if (next !== undefined) store.update(() => next);
		return step.out;
	};
	const client = Object.fromEntries(
		Object.entries(resources).map(([resource, actions]) => [
			resource,
			Object.fromEntries(
				Object.entries(actions as Record<string, AnyHandler>).map(([action, handler]) => [
					action,
					(...args: unknown[]) => run(`${resource}.${action}` as AdminOperationKey, handler, args),
				]),
			),
		]),
	) as unknown as AdminClient;
	return { ...client, getSnapshot: store.getSnapshot, updateSnapshot: store.update, subscribe: store.subscribe };
}
