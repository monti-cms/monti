import { type Fixtures, fixturesOf, type Scenario } from "../../fixtures/scenarios.ts";
import { type AdminClient, AdminClientError, type AdminErrorCode, type AdminOperationKey } from "./client.ts";
import { entries } from "./memory/entries.ts";
import { folders, mediaHandlers } from "./memory/library.ts";
import { config, keys, schema, sessionHandlers, templates } from "./memory/site.ts";
import { createFixtureStore, type Handlers, type Step } from "./memory/store.ts";
import { translationStatus } from "./memory/translation-status.ts";
import { trash } from "./memory/trash.ts";
import type { UploadTransport } from "./upload-transport.ts";

// 서버 없이 화면을 돌리는 메모리 어댑터: 고른 시나리오의 픽스처를 한 벌 복사해 쥐고, `AdminClient`의 작업을 그 위에서 푼다.
// 시나리오의 원본(`fixturesOf`)은 고치지 않는다. 응답 지연(`delayMs`)과 일부러 낼 오류(`failOn`)를 고를 수 있다.
//
// core의 거절 규칙을 따르되, 아래는 다르다.
// - 픽스처의 글이 `locales`에만 적고 작업본(`translations`)을 두지 않은 번역 언어는 원문의 값을 보인다. 그 글을 처음 고칠 때
//   그때의 원문 값으로 작업본을 만든다.
// - `entries.get` · `list`는 `draft`를 생략하면 작업본의 값을 돌려준다. `get`은 `draft: false`를 줄 때만 발행본을 읽는다.
//   `publish`도 발행본이 아니라 작업본을 돌려준다.
// - 참조를 바꿀 때(`replaceReferences`) 최상위 관계 필드의 작업본만 고치고, 발행본과 휴지통의 글은 그대로 둔다.
// - 글과 템플릿을 저장하거나 글을 영구 삭제해도 파일의 쓰는 곳(`uses`)을 다시 세지 않는다.
// - 글을 저장할 때 필드 값 · 본문 · 가리키는 대상과 넣는 폴더를 검사하지 않는다. 발행할 때만 빈 칸과 대상을 본다.
// - 되살린 항목의 원래 폴더가 없거나 이름 · 주소가 겹쳐도 폴더를 새로 만들거나 번호를 붙이지 않는다.
// - 폴더 목록은 만든 차례로 준다(core는 순서를 정하지 않는다).
// - 픽스처의 휴지통 줄에는 원래 모습(`trashed*`)이 없는 것이 있다. 그런 줄은 되살려도 돌아오는 것이 없다.

/** 작업 실패 설정: 고정 오류 코드·객체이거나, 입력을 보고 호출마다 실패 여부를 결정하는 함수. */
type FailRule = AdminErrorCode | AdminClientError | ((input: unknown) => AdminErrorCode | AdminClientError | undefined);

export interface MemoryClientOptions {
	scenario?: Scenario;
	/** 처음부터 로그인된 상태로 시작할지(기본 `true`). */
	signedIn?: boolean;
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
		session: sessionHandlers(options.signedIn),
	};
	const run = async (key: AdminOperationKey, handler: AnyHandler, args: unknown[]) => {
		const ms = delayOf(options.delayMs, key);
		if (ms > 0) await wait(ms);
		const failure = resolveFailure(options.failOn?.[key], args);
		if (failure instanceof AdminClientError) throw failure;
		if (failure !== undefined) throw new AdminClientError(failure, `${key} 작업을 일부러 실패시켰다`);
		const step = handler(store.getSnapshot(), ...args);
		const out = toJsonValue(step.out);
		const next = step.next;
		if (next !== undefined) store.update(() => next);
		return out;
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
