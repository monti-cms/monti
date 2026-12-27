import type { AdminPluginContext, EditorViewSpec, PluginPageSpec, PluginSpec, StatusBarItemSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

// 상태 줄 플러그인 단추와 편집기 전체 화면 모드: 표시할 항목과 차례, 끌어 놓은 뒤의 새 차례.

/** 표시할 상태 줄 항목 하나. `key`는 `<플러그인 이름>:<항목 id>`다. */
export interface ResolvedStatusBarItem<I extends StatusBarItemSpec> {
	key: string;
	plugin: string;
	item: I;
	label: string;
}

/** 지금 맥락으로 항목 하나를 푼다. 숨길 항목이거나 조건 · 라벨 계산이 오류를 내면 `null`이다. */
function resolveItem<I extends StatusBarItemSpec>(
	plugin: string,
	item: I,
	context: AdminPluginContext,
): ResolvedStatusBarItem<I> | null {
	try {
		if (item.when && !item.when(context)) return null;
		const label = typeof item.label === "function" ? item.label(context) : item.label;
		return { key: `${plugin}:${item.id}`, plugin, item, label };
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

type StatusBarSource<I extends StatusBarItemSpec, V extends EditorViewSpec> = PluginSpec<
	I,
	PluginPageSpec,
	PluginPageSpec,
	PluginPageSpec,
	V
>;

/** 플러그인들이 상태 줄에 등록한 단추 전부: 플러그인마다 팝업 단추 뒤에 전체 화면 모드 단추가 선다. 겹친 키는 먼저 등록한 것만 남긴다. */
export function registeredStatusBarItems<I extends StatusBarItemSpec, V extends EditorViewSpec>(
	plugins: readonly StatusBarSource<I, V>[],
): { key: string; plugin: string; item: I | V; isView: boolean }[] {
	const entries = firstOfEach(plugins, (plugin) => plugin.name).flatMap(
		({ name, statusBar = [], editorViews = [] }) => [
			...statusBar.map((item) => ({ key: `${name}:${item.id}`, plugin: name, item, isView: false })),
			...editorViews.map((item) => ({ key: `${name}:${item.id}`, plugin: name, item, isView: true })),
		],
	);
	return firstOfEach(entries, (entry) => entry.key);
}

/** 플러그인들이 등록한 항목을 지금 맥락으로 풀어, 숨김 목록을 제외하고 저장된 차례 → 나머지 등록 차례로 놓는다. */
export function resolveStatusBarItems<I extends StatusBarItemSpec, V extends EditorViewSpec>(
	plugins: readonly StatusBarSource<I, V>[],
	context: AdminPluginContext,
	savedOrder: readonly string[] = [],
	savedHidden: readonly string[] = [],
): ResolvedStatusBarItem<I | V>[] {
	const hidden = new Set(savedHidden);
	const resolved = registeredStatusBarItems(plugins).flatMap(({ plugin, item, key, isView }) => {
		if (hidden.has(key) || (isView && context.screen !== "editor")) return [];
		const found = resolveItem(plugin, item, context);
		return found === null ? [] : [found];
	});
	return inSavedOrder(resolved, savedOrder);
}

/** 지금 편집 화면에서 열 수 있는 전체 화면 모드 하나. */
export interface ResolvedEditorView<V extends EditorViewSpec> extends ResolvedStatusBarItem<V> {
	menuLabel: string;
}

/** 편집 화면에서 열 수 있는 전체 화면 모드를 등록 차례로 추린다. 상태 줄에서 숨긴 모드도 메뉴에서는 열 수 있다. */
export function resolveEditorViews<V extends EditorViewSpec>(
	plugins: readonly StatusBarSource<StatusBarItemSpec, V>[],
	context: AdminPluginContext,
): ResolvedEditorView<V>[] {
	if (context.screen !== "editor") return [];
	const views = firstOfEach(plugins, (plugin) => plugin.name).flatMap(({ name, editorViews = [] }) =>
		firstOfEach(editorViews, (view) => view.id).flatMap((view) => resolveItem(name, view, context) ?? []),
	);
	return views.map((view) => ({ ...view, menuLabel: view.item.menuLabel ?? view.label }));
}

/** `activeKey`를 `overKey` 자리로 옮긴 새 차례. 둘 중 하나라도 없으면 차례를 그대로 둔다. */
export function reorderStatusBarKeys(keys: readonly string[], activeKey: string, overKey: string): string[] {
	const to = keys.indexOf(overKey);
	if (!keys.includes(activeKey) || to < 0) return [...keys];
	const next = keys.filter((key) => key !== activeKey);
	next.splice(to, 0, activeKey);
	return next;
}
