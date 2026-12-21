import type { AdminPluginContext, PluginSpec, StatusBarItemSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

// 상태 줄 플러그인 단추: 표시할 항목과 차례, 끌어 놓은 뒤의 새 차례.

/** 표시할 상태 줄 항목 하나. `key`는 `<플러그인 이름>:<항목 id>`다. */
export interface ResolvedStatusBarItem<I extends StatusBarItemSpec> {
	key: string;
	plugin: string;
	item: I;
	label: string;
	badgeCount: number | undefined;
}

/** 지금 맥락으로 항목 하나를 푼다. 숨길 항목이거나 조건 · 라벨 · 배지 계산이 오류를 내면 `null`이다. */
function resolveItem<I extends StatusBarItemSpec>(
	plugin: string,
	item: I,
	context: AdminPluginContext,
): ResolvedStatusBarItem<I> | null {
	try {
		if (item.when && !item.when(context)) return null;
		const label = typeof item.label === "function" ? item.label(context) : item.label;
		const badgeCount = typeof item.badgeCount === "function" ? item.badgeCount(context) : item.badgeCount;
		return { key: `${plugin}:${item.id}`, plugin, item, label, badgeCount };
	} catch {
		return null;
	}
}

/** 저장된 차례에 있는 항목을 그 차례로 앞에, 나머지를 등록 차례로 뒤에 놓는다. 사라진 저장 키는 버린다. */
function inSavedOrder<T extends { key: string }>(items: readonly T[], savedOrder: readonly string[]): T[] {
	const byKey = new Map(items.map((item) => [item.key, item]));
	const saved = savedOrder.flatMap((key) => {
		const found = byKey.get(key);
		if (!found) return [];
		byKey.delete(key);
		return [found];
	});
	return [...saved, ...byKey.values()];
}

/** 플러그인들이 등록한 항목을 지금 맥락으로 풀어, 저장된 차례 → 나머지 등록 차례로 놓는다. */
export function resolveStatusBarItems<I extends StatusBarItemSpec>(
	plugins: readonly PluginSpec<I>[],
	context: AdminPluginContext,
	savedOrder: readonly string[] = [],
): ResolvedStatusBarItem<I>[] {
	const entries = firstOfEach(plugins, (plugin) => plugin.name).flatMap((plugin) =>
		(plugin.statusBar ?? []).map((item) => ({ plugin: plugin.name, item, key: `${plugin.name}:${item.id}` })),
	);
	const resolved = firstOfEach(entries, (entry) => entry.key).flatMap(({ plugin, item }) => {
		const found = resolveItem(plugin, item, context);
		return found === null ? [] : [found];
	});
	return inSavedOrder(resolved, savedOrder);
}

/** `activeKey`를 `overKey` 자리로 옮긴 새 차례. 둘 중 하나라도 없으면 차례를 그대로 둔다. */
export function reorderStatusBarKeys(keys: readonly string[], activeKey: string, overKey: string): string[] {
	const to = keys.indexOf(overKey);
	if (!keys.includes(activeKey) || to < 0) return [...keys];
	const next = keys.filter((key) => key !== activeKey);
	next.splice(to, 0, activeKey);
	return next;
}
