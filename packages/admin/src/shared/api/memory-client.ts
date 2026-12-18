import { type Fixtures, fixturesOf, type Scenario } from "../../fixtures/scenarios.ts";
import { type AdminClient, AdminClientError, type AdminErrorCode, type AdminOperationKey } from "./client.ts";
import { entries } from "./memory/entries.ts";
import { folders, mediaHandlers } from "./memory/library.ts";
import { config, keys, schema, sessionHandlers, templates, translationStatus } from "./memory/site.ts";
import { createFixtureStore, type Handlers, type Step } from "./memory/store.ts";
import { trash } from "./memory/trash.ts";
import type { UploadTransport } from "./upload-transport.ts";

// 서버 없이 화면을 돌리는 메모리 어댑터: 고른 시나리오의 픽스처를 한 벌 복사해 쥐고, `AdminClient`의 작업을 그 위에서 푼다.
// 시나리오의 원본(`fixturesOf`)은 고치지 않는다. 응답 지연(`delayMs`)과 일부러 낼 오류(`failOn`)를 고를 수 있다.
//
// core의 거절 규칙을 따르되, 아래는 다르다.
// - 글은 작업본 한 벌뿐이다. `get` · `update`는 `locale`을 보지 않고, 슬러그는 언어가 아니라 컬렉션 안에서 겹치지 않아야 한다.
//   `publish`도 발행본이 아니라 작업본을 돌려준다.
// - 글과 템플릿을 저장하거나 글을 영구 삭제해도 파일의 쓰는 곳(`uses`)을 다시 세지 않는다.
// - 글을 저장할 때 필드 값 · 본문 · 가리키는 대상과 넣는 폴더를 검사하지 않는다. 발행할 때만 빈 칸과 대상을 본다.
// - 되살린 항목의 원래 폴더가 없거나 이름 · 주소가 겹쳐도 폴더를 새로 만들거나 번호를 붙이지 않는다.
// - 폴더 목록은 만든 차례로 준다(core는 순서를 정하지 않는다).
// - 픽스처의 휴지통 줄에는 원래 모습(`trashed*`)이 없는 것이 있다. 그런 줄은 되살려도 돌아오는 것이 없다.

/** 작업 실패 설정: 고정 오류 코드·객체이거나, 입력을 보고 호출마다 실패 여부를 결정하는 함수. */
type FailRule = AdminErrorCode | AdminClientError | ((input: unknown) => AdminErrorCode | AdminClientError | undefined);

export interface MemoryClientOptions {
	scenario?: Scenario;
	/** 모든 작업 또는 작업별 응답 지연(ms). 0이면 바로 답한다. */
	delayMs?: number | Partial<Record<AdminOperationKey, number>>;
	/** 이 작업들은 상태를 바꾸지 않고 지정한 오류로 실패한다. */
	failOn?: Partial<Record<AdminOperationKey, FailRule>>;
}

/** 메모리 클라이언트: `AdminClient` 구현과 메모리 저장소 스냅샷 조회/구독 도우미. */
export type MemoryClient = AdminClient & {
	getSnapshot: () => Fixtures;
	updateSnapshot: (change: (prev: Fixtures) => Fixtures) => void;
	subscribe: (listener: () => void) => () => void;
};

/** 데모: 보낼 곳이 없으므로 바로 끝낸다. */
export const memoryTransport: UploadTransport = async (_ticket, _file, onProgress) => {
	onProgress?.(100);
};

type AnyHandler = (state: Fixtures, ...args: unknown[]) => Step<unknown>;

/** 네트워크 지연 흉내. */
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function delayOf(delayMs: MemoryClientOptions["delayMs"], key: AdminOperationKey): number {
	if (typeof delayMs === "number") return delayMs;
	return delayMs?.[key] ?? 0;
}

function resolveFailure(rule: FailRule | undefined, args: unknown[]): AdminErrorCode | AdminClientError | undefined {
	if (typeof rule === "function") return rule(args[0]);
	return rule;
}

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
		const ms = delayOf(options.delayMs, key);
		if (ms > 0) await wait(ms);
		const failure = resolveFailure(options.failOn?.[key], args);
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
