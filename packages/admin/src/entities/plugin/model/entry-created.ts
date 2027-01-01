import type { AdminEditorSessionEndEvent, AdminEntryCreatedEvent, AdminPluginApi, PluginSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

// 편집 화면에서 글에 생긴 일을 등록 차례대로 플러그인에 알린다.

/** 이름이 겹치면 먼저 온 것만 받고, 하나가 오류를 내도 나머지는 받는다. */
function tellEach(plugins: readonly PluginSpec[], tell: (plugin: PluginSpec) => void): void {
	for (const plugin of firstOfEach(plugins, ({ name }) => name)) {
		try {
			tell(plugin);
		} catch {
			// 플러그인의 오류는 저장 실패나 편집 화면의 오류로 보이지 않게 여기서 멈춘다.
		}
	}
}

/** 새 글이 만들어졌음을 알린다. */
export function notifyEntryCreated(
	plugins: readonly PluginSpec[],
	api: AdminPluginApi,
	event: AdminEntryCreatedEvent,
): void {
	tellEach(plugins, (plugin) => plugin.onEntryCreated?.(api, event));
}

/** 편집 화면을 떠났고 보내던 저장도 모두 끝났음을 알린다. */
export function notifyEditorSessionEnd(
	plugins: readonly PluginSpec[],
	api: AdminPluginApi,
	event: AdminEditorSessionEndEvent,
): void {
	tellEach(plugins, (plugin) => plugin.onEditorSessionEnd?.(api, event));
}
