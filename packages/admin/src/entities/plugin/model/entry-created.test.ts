import { expect, it, vi } from "vitest";
import { notifyEditorSessionEnd, notifyEntryCreated } from "./entry-created.ts";
import type { AdminPluginApi } from "./types.ts";

it("ADM-PLG-44 새 글이 만들어지면 등록한 플러그인마다 한 번 알리고 한 플러그인의 오류가 나머지를 막지 않는다", () => {
	const told = vi.fn();
	const api = {} as AdminPluginApi;
	const event = { collection: "posts", entryId: "e1", editorSessionId: "s1" };
	const plugin = (name: string, label = name) => ({
		name,
		onEntryCreated: (...args: unknown[]) => told(label, ...args),
	});
	const broken = {
		name: "broken",
		onEntryCreated: () => {
			throw new Error("플러그인 오류");
		},
	};
	notifyEntryCreated([broken, plugin("a"), { name: "quiet" }, plugin("b"), plugin("a", "겹친 a")], api, event);
	// ADM-PLG-44.1
	expect(told.mock.calls).toEqual([
		["a", api, event],
		["b", api, event],
	]);
});

it("ADM-PLG-45 편집 화면이 끝나면 등록한 플러그인마다 한 번 알리고 한 플러그인의 오류가 나머지를 막지 않는다", () => {
	const told = vi.fn();
	const api = {} as AdminPluginApi;
	const event = { editorSessionId: "s1" };
	const broken = {
		name: "broken",
		onEditorSessionEnd: () => {
			throw new Error("플러그인 오류");
		},
	};
	notifyEditorSessionEnd([broken, { name: "quiet" }, { name: "a", onEditorSessionEnd: told }], api, event);
	// ADM-PLG-45.1
	expect(told.mock.calls).toEqual([[api, event]]);
});
