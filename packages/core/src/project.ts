import type { MigrationSource } from "./db/migrate";
import { coreMigrations } from "./db/migrations";
import { checkPluginDefinitions, withPlugins } from "./engine/plugins";
import { validSchema } from "./engine/schema-file";
import type { MontiConfig, Plugin, ResourceTree, Schema } from "./engine/types";
import { admin } from "./resources/admin/admin";
import { config } from "./resources/config/config";
import { entries } from "./resources/entries/entries";
import { folders } from "./resources/folders/folders";
import { createKeys } from "./resources/keys/keys";
import { media } from "./resources/media/media";
import { schema } from "./resources/schema/schema";
import { session } from "./resources/session/session";
import { templates } from "./resources/templates/templates";
import { translationStatus } from "./resources/translation-status/translation-status";
import { trash } from "./resources/trash/trash";

/**
 * core의 리소스 트리(`resources`)와 `keys`가 내놓는 `withStoredKey`. `keys`는 플러그인이 등록한 키 서비스와 암호화
 * 비밀값을 쓴다.
 */
export function coreParts<R extends ResourceTree>(plugins: Plugin<R>[], secret?: string) {
	const { resource: keys, withStoredKey } = createKeys(checkPluginDefinitions(plugins), secret);
	const resources = {
		entries,
		translationStatus,
		templates,
		folders,
		media,
		trash,
		schema,
		config,
		keys,
		session,
		admin,
	};
	return { resources, tree: withPlugins(resources, plugins), withStoredKey };
}

export type CoreResources = ReturnType<typeof coreParts>["resources"];

/** DB를 변경하기 전에 스키마 검사와 플러그인 조립을 한 곳에서 끝낸다. */
export function checkProject(schema: Schema, config: MontiConfig<CoreResources>, secret?: string) {
	const plugins = config.plugins ?? [];
	return { schema: validSchema(schema), plugins, ...coreParts(plugins, secret) };
}

/** 코어와 플러그인의 내장 단계는 모든 시작·적용 경로에서 같은 순서이다. */
export function builtInSources<R extends ResourceTree>(plugins: Plugin<R>[]): MigrationSource[] {
	return [
		["@monti-cms/core", coreMigrations],
		...plugins.map((plugin): MigrationSource => [plugin.name, plugin.migrations ?? []]),
	];
}
