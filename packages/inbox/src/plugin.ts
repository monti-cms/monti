import { type Monti, MontiError, type Plugin } from "@monti-cms/core";
import { initial } from "./db/migrations/0001-initial";
import { createEventHandler } from "./events/handler";
import { createOperation } from "./operations/create";
import { deleteOperation } from "./operations/delete";
import { fetchLinkOperation } from "./operations/fetch-link";
import { getOperation } from "./operations/get";
import { listOperation } from "./operations/list";
import { promoteOperation } from "./operations/promote";
import { tagsOperation } from "./operations/tags";
import { updateOperation } from "./operations/update";
import type {
	DryRunClient,
	InboxClient,
	InboxDryRunClient,
	InboxPluginOptions,
	InboxTransactionClient,
	TransactionClient,
} from "./types";

/** `monti.config.ts`의 `plugins`에 등록하는 인박스 서버 플러그인. */
export function inbox(options: InboxPluginOptions = {}): Plugin {
	return {
		name: "@monti-cms/inbox",
		migrations: [initial],
		operations: {
			inbox: {
				list: listOperation,
				get: getOperation,
				tags: tagsOperation,
				create: createOperation,
				update: updateOperation,
				delete: deleteOperation,
				promote: promoteOperation,
				fetchLink: fetchLinkOperation,
			},
		},
		onEvent: createEventHandler(options),
	};
}

function readInboxResource(client: object): Partial<InboxClient> {
	const resource = Reflect.get(client, "inbox");
	if (typeof resource !== "object" || resource === null) {
		throw new MontiError("BAD_REQUEST", "엔진에 inbox() 플러그인이 등록되어 있지 않다");
	}
	return resource as Partial<InboxClient>;
}

function isFn<T extends (...args: never[]) => unknown>(value: T | undefined): value is T {
	return typeof value === "function";
}

/**
 * `inbox()` 플러그인이 등록된 `monti`나 `transaction`·`dryRun`의 `tx`에서 `inbox` 작업을 꺼낸다. 엔진이 실행 문맥마다 부를 수
 * 있는 작업만 담아 두므로, `transaction`에는 외부 효과(`fetchLink`)를 빼고, `dryRun`에는 쓰기만 돌려준다.
 */
export function inboxOf(monti: Monti): InboxClient;
export function inboxOf(tx: TransactionClient): InboxTransactionClient;
export function inboxOf(tx: DryRunClient): InboxDryRunClient;
export function inboxOf(
	client: Monti | TransactionClient | DryRunClient,
): InboxClient | InboxTransactionClient | InboxDryRunClient {
	const { list, get, tags, fetchLink, create, update, delete: remove, promote } = readInboxResource(client);
	if (!isFn(create) || !isFn(update) || !isFn(remove) || !isFn(promote)) {
		throw new MontiError("BAD_REQUEST", "엔진에 inbox() 플러그인의 쓰기 작업이 등록되어 있지 않다");
	}
	const writes: InboxDryRunClient = { create, update, delete: remove, promote };
	const entries = Reflect.get(client, "entries");
	const needsReads =
		typeof entries === "object" && entries !== null && typeof Reflect.get(entries, "list") === "function";
	const needsEffects = typeof Reflect.get(client, "transaction") === "function";
	if (!needsReads) return writes;
	if (!isFn(list) || !isFn(get) || !isFn(tags)) {
		throw new MontiError("BAD_REQUEST", "엔진에 inbox() 플러그인의 읽기 작업이 등록되어 있지 않다");
	}
	const all: InboxTransactionClient = { list, get, tags, ...writes };
	if (!needsEffects) return all;
	if (!isFn(fetchLink)) {
		throw new MontiError("BAD_REQUEST", "엔진에 inbox() 플러그인의 효과 작업이 등록되어 있지 않다");
	}
	return { ...all, fetchLink };
}
