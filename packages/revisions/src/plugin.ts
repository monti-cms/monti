import { MontiError, type Plugin } from "@monti-cms/core";
import { initial } from "./db/migrations/0001-initial";
import { createEventHandler } from "./events/handler";
import type { RevisionsPluginOptions } from "./types";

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
		onEvent,
	};
}
