import { type Monti, MontiError, type Plugin } from "@monti-cms/core";
import { initial } from "./db/migrations/0001-initial";
import { createEventHandler } from "./events/handler";
import { deleteOperation } from "./operations/delete";
import { getOperation } from "./operations/get";
import { listOperation } from "./operations/list";
import { restoreOperation } from "./operations/restore";
import type { DryRunClient, RevisionsClient, RevisionsPluginOptions, TransactionClient } from "./types";

/** PostgreSQL `integer`의 최대값. */
const MAX_INTEGER = 2_147_483_647;

/** 플러그인 옵션의 `maxPerLocale` 범위를 검증한다. */
function validateOptions(options: RevisionsPluginOptions): void {
	const { maxPerLocale } = options;
	if (maxPerLocale === undefined) return;
	if (!Number.isInteger(maxPerLocale) || maxPerLocale < 1 || maxPerLocale > MAX_INTEGER) {
		throw new MontiError("BAD_REQUEST", "maxPerLocale은 1 이상 2_147_483_647 이하의 정수여야 한다");
	}
}

/** `monti.config.ts`의 `plugins`에 등록하는 발행 이력 서버 플러그인. */
export function revisions(options: RevisionsPluginOptions = {}): Plugin {
	validateOptions(options);
	const onEvent = createEventHandler(options);
	return {
		name: "@monti-cms/revisions",
		migrations: [initial],
		operations: {
			revisions: {
				list: listOperation,
				get: getOperation,
				delete: deleteOperation,
				restore: restoreOperation,
			},
		},
		onEvent,
	};
}

interface RawRevisionsResource {
	list?: RevisionsClient["list"];
	get?: RevisionsClient["get"];
	delete?: RevisionsClient["delete"];
	restore?: RevisionsClient["restore"];
}

function readRevisionsResource(client: object): RawRevisionsResource {
	const resource = Reflect.get(client, "revisions");
	if (typeof resource !== "object" || resource === null) {
		throw new MontiError("BAD_REQUEST", "엔진에 revisions() 플러그인이 등록되어 있지 않다");
	}
	return resource as RawRevisionsResource;
}

/** `revisions()` 플러그인이 등록된 `monti`나 `transaction`·`dryRun`의 `tx`에서 `revisions` 작업을 꺼낸다. */
export function revisionsOf(monti: Monti): RevisionsClient;
export function revisionsOf(tx: TransactionClient): RevisionsClient;
export function revisionsOf(tx: DryRunClient): Pick<RevisionsClient, "delete" | "restore">;
export function revisionsOf(
	client: Monti | TransactionClient | DryRunClient,
): RevisionsClient | Pick<RevisionsClient, "delete" | "restore"> {
	const resource = readRevisionsResource(client);
	if (typeof resource.delete !== "function" || typeof resource.restore !== "function") {
		throw new MontiError("BAD_REQUEST", "엔진에 revisions() 플러그인의 쓰기 작업이 등록되어 있지 않다");
	}
	if (typeof resource.list === "function" && typeof resource.get === "function") {
		return { list: resource.list, get: resource.get, delete: resource.delete, restore: resource.restore };
	}
	return { delete: resource.delete, restore: resource.restore };
}
