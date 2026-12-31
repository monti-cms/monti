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
	const { list, get, tags, fetchLink, ...rest } = readInboxResource(client);
	const { create, update, delete: remove, promote } = rest;
	if (create === undefined || update === undefined || remove === undefined || promote === undefined) {
		throw new MontiError("BAD_REQUEST", "엔진에 inbox() 플러그인의 쓰기 작업이 등록되어 있지 않다");
	}
	const writes: InboxDryRunClient = { create, update, delete: remove, promote };
	if (list === undefined || get === undefined || tags === undefined) return writes;
	const all: InboxTransactionClient = { list, get, tags, ...writes };
	return fetchLink === undefined ? all : { ...all, fetchLink };
}
