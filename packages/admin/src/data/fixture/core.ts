import type { Core, Resource } from "../types.ts";
import { fixtureFolders, fixtureMedia, fixtureTemplates, fixtureTrash } from "./content.ts";
import type { FixtureContext } from "./context.ts";
import { fixtureEntries } from "./entries.ts";
import { type Scenario, seedState } from "./scenarios.ts";
import {
	fixtureAdmin,
	fixtureConfig,
	fixtureKeys,
	fixtureSchema,
	fixtureSession,
	fixtureTranslationStatus,
} from "./site.ts";
import { fail, idFactory } from "./util.ts";

/** 작업 하나의 부름: 실패를 주입하는 함수가 받는다. */
export interface FixtureCall {
	resource: Resource;
	action: string;
	input: unknown;
}

export interface FixtureOptions {
	/** 모든 작업의 지연(ms). 기본 0. */
	latency?: number;
	/** 부를 때마다 묻는다: 돌려준 오류를 던진다(undefined면 그대로 실행). 시나리오의 실패보다 먼저다. */
	fail?: (call: FixtureCall) => unknown;
	/** 쓰기가 찍는 지금 시각. 기본은 실제 시계. */
	now?: () => Date;
}

/** 로그인하지 않아도 부를 수 있는 작업(@monti-cms/http의 공개 작업과 같다). */
const PUBLIC = new Set(["session.get", "session.create", "admin.create"]);

/** `errors:read`에서 실패하는 읽기: 틀(세션 · 스키마 · 설정)은 그려지고 화면의 목록과 상세가 실패한다. */
const FAILING_READS = new Set(["entries", "folders", "media", "trash", "keys", "templates", "translationStatus"]);
const READ_ACTIONS = new Set(["list", "get"]);

/** 읽어 둔 뒤 다른 곳에서 먼저 저장된 것처럼: 잠금 비교 전에 대상의 `updated_at`을 1초 뒤로 민다. */
function savedElsewhere(context: FixtureContext, call: FixtureCall): void {
	const input = call.input as { id?: string; locale?: string; expected_updated_at?: string } | undefined;
	if (input?.expected_updated_at === undefined || input.id === undefined) return;
	const bump = (time: Date) => new Date(time.getTime() + 1000);
	if (call.resource === "entries" && call.action === "update") {
		const row = context.state.entries.get(input.id);
		const copies = row?.locales.get(input.locale ?? row.source_locale);
		if (copies !== undefined) copies.draft.updated_at = bump(copies.draft.updated_at);
	}
	if (call.resource === "templates" && call.action === "update") {
		const template = context.state.templates.get(input.id);
		if (template !== undefined) template.updated_at = bump(template.updated_at);
	}
}

/** 시나리오가 더하는 실패. */
function scenarioFailure(scenario: Scenario, context: FixtureContext, call: FixtureCall): void {
	if (scenario === "errors:read" && FAILING_READS.has(call.resource) && READ_ACTIONS.has(call.action)) {
		throw new TypeError("fixture: 서버에 닿지 못했다");
	}
	if (scenario === "errors:conflict") savedElsewhere(context, call);
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 리소스의 작업마다 지연 · 로그인 확인 · 실패 주입을 씌운다. */
function guarded<T extends object>(
	resource: Resource,
	operations: T,
	before: (call: FixtureCall) => void,
	latency: number,
): T {
	const wrapped: Record<string, (input: unknown) => Promise<unknown>> = {};
	for (const [action, run] of Object.entries(operations) as [string, (input: unknown) => Promise<unknown>][]) {
		wrapped[action] = async (input) => {
			if (latency > 0) await wait(latency);
			before({ resource, action, input });
			return run(input);
		};
	}
	return wrapped as T;
}

/**
 * fixture 어댑터: 모양은 `Core` 그 자체(같은 키 경로 · 시그니처)이고, 메모리 상태 위에서 서버처럼 거르고 자르고 센다. 쓰기는
 * 상태를 실제로 바꾸고, 실패는 core와 같은 `code`(`CoreError`)다. 시나리오마다 새 상태로 시작한다.
 */
export function fixtureCore(scenario: Scenario = "default", options: FixtureOptions = {}): Core {
	const ids = idFactory(0xf);
	const context: FixtureContext = { state: seedState(scenario), now: options.now ?? (() => new Date()), newId: ids };
	const before = (call: FixtureCall) => {
		if (!PUBLIC.has(`${call.resource}.${call.action}`) && !context.state.signedIn) {
			fail("UNAUTHORIZED", "로그인이 필요하다");
		}
		const injected = options.fail?.(call);
		if (injected !== undefined) throw injected;
		scenarioFailure(scenario, context, call);
	};
	const latency = options.latency ?? 0;
	const resources: Core = {
		entries: fixtureEntries(context),
		translationStatus: fixtureTranslationStatus(context),
		templates: fixtureTemplates(context),
		folders: fixtureFolders(context),
		media: fixtureMedia(context),
		trash: fixtureTrash(context),
		schema: fixtureSchema(context),
		config: fixtureConfig(context),
		keys: fixtureKeys(context),
		session: fixtureSession(context),
		admin: fixtureAdmin(context),
	};
	return Object.fromEntries(
		Object.entries(resources).map(([resource, operations]) => [
			resource,
			guarded(resource as Resource, operations, before, latency),
		]),
	) as Core;
}
