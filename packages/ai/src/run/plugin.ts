import type { Plugin } from "@monti-cms/core";
import { initial } from "../db/migrations/0001-initial";
import { modelTarget } from "../db/migrations/0002-model-target";
import { createAiKeyServices } from "../providers/adapters";
import type { AiPluginOptions } from "./types";

/** `ai()`가 만든 플러그인마다 받은 옵션. 플러그인 인스턴스가 사라지면 함께 사라진다. */
const optionsByPlugin = new WeakMap<Plugin, AiPluginOptions>();

/**
 * `monti.config.ts`의 `plugins`에 넣는 AI 플러그인: `ai` 스키마 마이그레이션과 내장 AI 공급자 5종의 키 서비스를 등록하고,
 * 도구에서 뺄 작업 목록(`exclude`)을 보관한다.
 */
export function ai(options?: AiPluginOptions): Plugin {
	const plugin: Plugin = {
		name: "@monti-cms/ai",
		migrations: [initial, modelTarget],
		keyServices: createAiKeyServices(),
	};
	optionsByPlugin.set(plugin, options ?? {});
	return plugin;
}

/** `plugins` 중 `ai()`가 만든 플러그인의 옵션. 없으면 `undefined`다. */
export function aiOptionsOf(plugins: readonly Plugin[]): AiPluginOptions | undefined {
	const plugin = plugins.find((candidate) => optionsByPlugin.has(candidate));
	return plugin === undefined ? undefined : optionsByPlugin.get(plugin);
}
