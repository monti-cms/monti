import type { AdminEntryCreatedEvent, AdminPluginApi, PluginSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

/** 새 글이 만들어졌음을 등록 차례대로 플러그인에 알린다. 이름이 겹치면 먼저 온 것만 받고, 하나가 오류를 내도 나머지는 받는다. */
export function notifyEntryCreated(
	plugins: readonly PluginSpec[],
	api: AdminPluginApi,
	event: AdminEntryCreatedEvent,
): void {
	for (const plugin of firstOfEach(plugins, ({ name }) => name)) {
		try {
			plugin.onEntryCreated?.(api, event);
		} catch {
			// 글은 이미 저장되었다. 플러그인의 오류는 저장 실패로 보이지 않게 여기서 멈춘다.
		}
	}
}
