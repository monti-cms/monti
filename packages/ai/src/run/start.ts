import { MontiError } from "@monti-cms/core";
import { createConversation, getConversation, listConversations } from "../db/conversations";
import { getSettings, updateSettings } from "../db/settings";
import type { AiDatabase } from "../db/types";
import { listModels } from "../providers/models";
import { buildTools } from "../tools/build";
import { complete } from "./complete";
import { deleteIdleConversation, run } from "./loop";
import { aiOptionsOf } from "./plugin";
import type { AiEngine, AiRunInput, CompleteInput, MontiAi, StartAiOptions, UpdateAiSettingsInput } from "./types";

/**
 * AI 엔진을 시작한다. `monti`의 설정에 `ai()` 플러그인이 없거나, 그 `exclude`에 명세에 없는 작업이 있거나, 도구 이름이 겹치면
 * `BAD_REQUEST`다. 도구는 여기서 한 번 만들어 모든 실행이 함께 쓴다.
 */
export async function startAi(options: StartAiOptions): Promise<MontiAi> {
	const { monti } = options;
	const config = await monti.config.get({});
	const pluginOptions = aiOptionsOf(config.plugins ?? []);
	if (pluginOptions === undefined) throw new MontiError("BAD_REQUEST", "`ai()` 플러그인이 등록되지 않았습니다");
	const built = buildTools(monti, { exclude: pluginOptions.exclude });
	return aiOf({ db: options.db.withTables<AiDatabase>(), monti, built });
}

/** `engine` 위의 `MontiAi`. */
function aiOf(engine: AiEngine): MontiAi {
	function runWith(input: AiRunInput) {
		return run(engine, input);
	}
	function completeWith(input: CompleteInput) {
		return complete(engine, input);
	}
	return {
		settings: settingsOf(engine),
		models: modelsOf(engine),
		conversations: conversationsOf(engine),
		run: runWith,
		complete: completeWith,
	};
}

function settingsOf({ db }: AiEngine): MontiAi["settings"] {
	function get() {
		return getSettings(db);
	}
	function update(input: UpdateAiSettingsInput) {
		return updateSettings(db, input);
	}
	return { get, update };
}

function modelsOf({ db, monti }: AiEngine): MontiAi["models"] {
	function list(input: { keyId: string; signal?: AbortSignal }) {
		return listModels({ db, monti, ...input });
	}
	return { list };
}

function conversationsOf(engine: AiEngine): MontiAi["conversations"] {
	const { db } = engine;
	function list() {
		return listConversations(db);
	}
	function create(input?: { title?: string }) {
		return createConversation(db, input?.title);
	}
	function get(input: { id: string }) {
		return getConversation(db, input.id);
	}
	function remove(input: { id: string }) {
		return deleteIdleConversation(engine, input.id);
	}
	return { list, create, get, delete: remove };
}
