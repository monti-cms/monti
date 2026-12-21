import type { AdminDiagnoseContext, AdminDiagnostic, PluginSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

// 플러그인들의 글쓰기 진단을 모은다.

/** 진단 하나와 그것을 낸 플러그인. `key`는 `<플러그인 이름>:<진단 id>`다. */
export interface CollectedDiagnostic extends AdminDiagnostic {
	key: string;
	plugin: string;
}

/** 플러그인 하나의 진단. 진단 함수가 없거나 오류를 내면 없다. */
function diagnose(plugin: PluginSpec, context: AdminDiagnoseContext): readonly AdminDiagnostic[] {
	try {
		return plugin.diagnoseEntry?.(context) ?? [];
	} catch {
		return [];
	}
}

/** 등록 차례대로 각 플러그인의 `diagnoseEntry` 결과를 모은다. 이름이나 진단 id가 겹치면 먼저 온 것만 남긴다. */
export function collectPluginDiagnostics(
	plugins: readonly PluginSpec[],
	context: AdminDiagnoseContext,
): CollectedDiagnostic[] {
	const collected = firstOfEach(plugins, (plugin) => plugin.name).flatMap((plugin) =>
		diagnose(plugin, context).map((diagnostic) => ({
			...diagnostic,
			key: `${plugin.name}:${diagnostic.id}`,
			plugin: plugin.name,
		})),
	);
	return firstOfEach(collected, (item) => item.key);
}
