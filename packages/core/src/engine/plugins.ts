import { checkMigrationStepNames } from "../db/migrate";
import { MontiError } from "./errors";
import type { KeyCheckContext, KeyServiceDefinition, KeyServiceInfo, Operation, Plugin, ResourceTree } from "./types";

/**
 * `monti` 최상위에 오는 메서드 이름: 엔진이 다는 것과 `startMonti`가 더하는 `withStoredKey`. 리소스 이름으로 쓰면 메서드를
 * 가리거나 메서드에 가려진다.
 */
const ENGINE_METHODS = ["spec", "transaction", "dryRun", "onEvent", "flushEvents", "withStoredKey"];

/**
 * The resource tree with each plugin's operations added at `<resource>.<action>`. A plugin may add actions to an
 * existing resource; a path that is already taken, by the core or by an earlier plugin, is rejected, and so is a
 * resource named after an engine method. `resources` is left as it is.
 */
export function withPlugins<R extends ResourceTree>(resources: ResourceTree, plugins: Plugin<R>[]): ResourceTree {
	const tree: ResourceTree = { ...resources };
	for (const plugin of plugins) {
		for (const [resource, actions] of Object.entries(plugin.operations ?? {})) {
			if (ENGINE_METHODS.includes(resource)) {
				throw new MontiError(
					"CONFLICT",
					`플러그인 "${plugin.name}"의 리소스 이름 "${resource}"이 엔진 메서드와 겹친다`,
				);
			}
			tree[resource] = addActions(tree[resource], actions, plugin.name, resource);
		}
	}
	return tree;
}

function addActions<R extends ResourceTree>(
	existing: Operation | ResourceTree | undefined,
	actions: Record<string, Operation<R>>,
	plugin: string,
	resource: string,
): ResourceTree {
	const merged: ResourceTree = { ...(existing as ResourceTree | undefined) };
	for (const [action, operation] of Object.entries(actions)) {
		if (Object.hasOwn(merged, action)) {
			throw new MontiError(
				"CONFLICT",
				`The plugin "${plugin}" adds the operation "${resource}.${action}", whose path is already taken.`,
			);
		}
		merged[action] = operation as Operation;
	}
	return merged;
}

/** 마이그레이션 출처로 코어와 프로젝트가 쓰는 이름: 플러그인 이름으로 쓸 수 없다. */
const RESERVED_SOURCES = ["@monti-cms/core", "project"];

/**
 * 플러그인 이름은 마이그레이션 출처가 되므로 예약된 출처 이름이면 `BAD_REQUEST`, 서로 겹치면 `CONFLICT`로 거절한다.
 */
function checkPluginNames<R extends ResourceTree>(plugins: Plugin<R>[]): void {
	const names = plugins.map((plugin) => plugin.name);
	const reserved = names.find((name) => RESERVED_SOURCES.includes(name));
	if (reserved !== undefined) throw new MontiError("BAD_REQUEST", `플러그인 이름 "${reserved}"은 예약된 출처 이름이다`);
	const duplicate = names.find((name, index) => names.indexOf(name) !== index);
	if (duplicate !== undefined) throw new MontiError("CONFLICT", `플러그인 이름 "${duplicate}"이 중복된다`);
}

/** 플러그인 이름·마이그레이션 단계·키 서비스의 구조를 조립과 마이그레이션 전에 공통으로 검사한다. */
export function checkPluginDefinitions<R extends ResourceTree>(plugins: Plugin<R>[]): RegisteredKeyService[] {
	checkPluginNames(plugins);
	for (const plugin of plugins) checkMigrationStepNames(plugin.migrations ?? []);
	return keyServicesOf(plugins);
}

/** 등록된 키 서비스: 밖에 보여 주는 정보(`info`)와, 밖에 내놓지 않는 연결 확인 함수. */
export interface RegisteredKeyService {
	info: KeyServiceInfo;
	check(secret: string, context?: KeyCheckContext): Promise<void>;
}

/**
 * 플러그인들이 등록한 키 서비스를 등록 순서대로 돌려준다. 저장된 키는 `service`로만 확인 함수와 짝지으므로, 빈 `service`는
 * `BAD_REQUEST`, 겹치는 `service`는 같은 플러그인 안이든 사이든 `CONFLICT`로 거절한다.
 */
export function keyServicesOf<R extends ResourceTree>(plugins: Plugin<R>[]): RegisteredKeyService[] {
	const registered = new Map<string, RegisteredKeyService>();
	for (const plugin of plugins) {
		for (const definition of plugin.keyServices ?? []) {
			const { service } = definition;
			if (service.trim() === "") {
				throw new MontiError("BAD_REQUEST", `플러그인 "${plugin.name}"의 키 서비스에 \`service\`가 비어 있다`);
			}
			const earlier = registered.get(service);
			if (earlier !== undefined) {
				throw new MontiError(
					"CONFLICT",
					`플러그인 "${plugin.name}"의 키 서비스 "${service}"는 플러그인 "${earlier.info.plugin}"이 이미 등록했다`,
				);
			}
			const check: RegisteredKeyService["check"] = (...args) => definition.check(...args);
			registered.set(service, { info: keyServiceInfoOf(definition, plugin.name), check });
		}
	}
	return [...registered.values()];
}

function keyServiceInfoOf(definition: KeyServiceDefinition, plugin: string): KeyServiceInfo {
	const { service } = definition;
	const label = definition.label?.trim() || service;
	const description = definition.description?.trim();
	return {
		service,
		label,
		...(description ? { description } : {}),
		...(definition.baseUrl === true ? { baseUrl: true } : {}),
		plugin,
	};
}
