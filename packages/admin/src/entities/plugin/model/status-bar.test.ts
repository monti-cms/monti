import { describe, expect, it } from "vitest";
import {
	reorderStatusBarKeys,
	resolveEditorSlashItems,
	resolveEditorViews,
	resolveStatusBarItems,
} from "./status-bar.ts";
import type { AdminPluginContext, PluginSpec } from "./types.ts";

const context: AdminPluginContext = { screen: "list", collection: "posts", locale: "ko" };

const plugin = (name: string, items: PluginSpec["statusBar"]): PluginSpec => ({ name, statusBar: items });
const keysOf = (plugins: readonly PluginSpec[], savedOrder?: readonly string[]) =>
	resolveStatusBarItems(plugins, context, savedOrder).map((item) => item.key);
const fail = (): never => {
	throw new Error("플러그인 오류");
};

describe("상태 줄 항목", () => {
	it("ADM-PLG-7 저장된 순서와 화면 조건을 합쳐 표시할 상태 줄 항목을 순서대로 추린다", () => {
		const plugins = [
			plugin("deploy", [{ id: "main", label: "배포" }]),
			plugin("mdx", [{ id: "main", label: "MDX", when: () => false }]),
			plugin("seo", [{ id: "main", label: "SEO" }]),
			plugin("stats", [{ id: "main", label: "통계" }]),
		];
		const keys = keysOf(plugins, ["seo:main", "removed:old", "deploy:main"]);
		// ADM-PLG-7.1
		expect(keys.filter((key) => key === "removed:old" || key === "mdx:main")).toEqual([]);
		// ADM-PLG-7.2
		expect(keys).toEqual(["seo:main", "deploy:main", "stats:main"]);
	});

	it("ADM-PLG-31 이전 버전이 남긴 숨김 목록이 있어도 상태 줄 항목은 숨기지 않고 드래그 순서만 보존한다", () => {
		const plugins = [
			plugin("deploy", [{ id: "main", label: "배포" }]),
			plugin("seo", [{ id: "main", label: "SEO" }]),
			plugin("stats", [{ id: "main", label: "통계" }]),
		];
		// ADM-PLG-31.1
		expect(keysOf(plugins, ["seo:main", "gone:old"])).toEqual(["seo:main", "deploy:main", "stats:main"]);
	});

	it("ADM-PLG-9 상태 줄 항목의 조건이나 라벨 계산에서 오류가 나면 그 항목만 건너뛴다", () => {
		const plugins = [
			plugin("when", [{ id: "main", label: "조건", when: fail }]),
			plugin("label", [{ id: "main", label: fail }]),
			plugin("ok", [{ id: "main", label: "정상" }]),
		];
		// ADM-PLG-9.1
		expect(keysOf(plugins)).toEqual(["ok:main"]);
	});

	it("ADM-PLG-11 플러그인 이름이나 항목 id가 겹치면 먼저 등록한 항목만 남긴다", () => {
		const plugins = [
			plugin("alpha", [
				{ id: "dup", label: "첫째" },
				{ id: "dup", label: "둘째" },
			]),
			plugin("alpha", [{ id: "other", label: "셋째" }]),
		];
		// ADM-PLG-11.1
		expect(resolveStatusBarItems(plugins, context).map(({ key, label }) => [key, label])).toEqual([
			["alpha:dup", "첫째"],
		]);
	});

	it("라벨 함수는 지금 맥락으로 계산하고 조건이 참인 항목은 남긴다", () => {
		const plugins: PluginSpec[] = [
			{ name: "diag-only" },
			plugin("deploy", [
				{
					id: "main",
					label: (ctx) => `배포 ${ctx.collection}`,
					when: (ctx) => ctx.screen === "list",
				},
			]),
			plugin("seo", [{ id: "main", label: "SEO" }]),
		];
		expect(resolveStatusBarItems(plugins, context).map(({ label }) => label)).toEqual(["배포 posts", "SEO"]);
	});
});

describe("편집기 전체 화면 모드", () => {
	const editor: AdminPluginContext = { screen: "editor", collection: "posts", entryId: "e1", locale: "ko" };

	it("ADM-PLG-33 등록된 플러그인의 편집기 전체 화면 모드를 조건과 중복 제거를 거쳐 추린다", () => {
		const plugins: PluginSpec[] = [
			{
				name: "revisions",
				editorViews: [
					{ id: "broken", label: "오류", when: fail },
					{ id: "hidden", label: "숨김", when: () => false },
					{ id: "history", label: "이력", when: (ctx) => ctx.screen === "editor" },
					{ id: "history", label: "겹친 이력" },
				],
			},
		];
		// ADM-PLG-33.1
		expect(resolveEditorViews(plugins, editor).map(({ key, label }) => [key, label])).toEqual([
			["revisions:history", "이력"],
		]);
	});

	it('ADM-PLG-37 `placement: "topbar"`인 편집기 전체 화면 모드는 상태 줄 항목에서 제외되고 편집기 모드 목록에 `topbar`로 포함된다', () => {
		const plugins: PluginSpec[] = [
			{ name: "mdx", editorViews: [{ id: "source", label: "MDX", placement: "topbar" }] },
			{ name: "revisions", editorViews: [{ id: "history", label: "이력" }] },
		];
		// ADM-PLG-37.1
		expect(resolveStatusBarItems(plugins, editor, ["mdx:source"]).map(({ key }) => key)).toEqual(["revisions:history"]);
		// ADM-PLG-37.2
		expect(resolveEditorViews(plugins, editor).map(({ key, placement }) => [key, placement])).toEqual([
			["mdx:source", "topbar"],
			["revisions:history", "statusBar"],
		]);
	});

	it("메뉴 이름이 없으면 단추 이름을 쓰고 편집 화면 밖에서는 아무것도 내놓지 않는다", () => {
		const plugins: PluginSpec[] = [
			{ name: "plain" },
			{
				name: "views",
				editorViews: [
					{ id: "a", label: (ctx) => `보기 ${ctx.entryId}` },
					{ id: "b", label: "이력", menuLabel: "발행 이력" },
				],
			},
		];
		expect(resolveEditorViews(plugins, editor).map(({ menuLabel }) => menuLabel)).toEqual(["보기 e1", "발행 이력"]);
		expect(resolveEditorViews(plugins, context)).toEqual([]);
	});

	it("상태 줄에는 플러그인마다 팝업 단추 뒤에 전체 화면 모드 단추가 서고 저장된 차례를 따른다", () => {
		const plugins: PluginSpec[] = [
			{
				name: "revisions",
				statusBar: [{ id: "main", label: "팝업" }],
				editorViews: [{ id: "history", label: "이력" }],
			},
			plugin("seo", [{ id: "main", label: "SEO" }]),
		];
		const keys = (order?: string[]) => resolveStatusBarItems(plugins, editor, order).map(({ key }) => key);
		expect(keys()).toEqual(["revisions:main", "revisions:history", "seo:main"]);
		expect(keys(["seo:main", "revisions:history"])).toEqual(["seo:main", "revisions:history", "revisions:main"]);
		expect(keysOf(plugins)).toEqual(["revisions:main", "seo:main"]);
	});
});

describe("상태 줄 단추 옮기기", () => {
	it("ADM-PLG-13 상태 줄 단추를 다른 단추 자리로 옮기면 바뀐 키 순서를 계산한다", () => {
		const keys = ["deploy:main", "seo:main", "stats:main"];
		// ADM-PLG-13.1
		expect(reorderStatusBarKeys(keys, "stats:main", "deploy:main")).toEqual(["stats:main", "deploy:main", "seo:main"]);
	});

	it("앞의 단추를 뒤 단추 자리로 옮기면 그 뒤에 놓는다", () => {
		expect(reorderStatusBarKeys(["deploy:main", "seo:main", "stats:main"], "deploy:main", "stats:main")).toEqual([
			"seo:main",
			"stats:main",
			"deploy:main",
		]);
	});

	it("같은 자리나 없는 키로 옮기면 차례를 그대로 둔다", () => {
		const keys = ["deploy:main", "seo:main", "stats:main"];
		expect(reorderStatusBarKeys(keys, "seo:main", "seo:main")).toEqual(keys);
		expect(reorderStatusBarKeys(keys, "gone:main", "seo:main")).toEqual(keys);
		expect(reorderStatusBarKeys(keys, "deploy:main", "gone:main")).toEqual(keys);
	});
});

describe("편집기 슬래시 플러그인 항목", () => {
	const editor: AdminPluginContext = { screen: "editor", collection: "posts", entryId: "e1", locale: "ko" };

	it("ADM-PLG-43 등록된 플러그인의 편집기 슬래시 항목은 when 조건과 중복·예외를 걸러 추린다", () => {
		const plugins: PluginSpec[] = [
			{
				name: "inbox",
				editorSlash: [
					{ id: "broken", label: "오류", when: fail },
					{ id: "hidden", label: "숨김", when: () => false },
					{ id: "pick", label: (lang) => (lang === "en" ? "Inbox" : "인박스"), keywords: "자료", when: () => true },
					{ id: "pick", label: "중복" },
				],
			},
			{
				name: "inbox",
				editorSlash: [{ id: "other", label: "중복 플러그인" }],
			},
		];
		// ADM-PLG-43.1
		expect(resolveEditorSlashItems(plugins, editor).map(({ key, label, keywords }) => [key, label, keywords])).toEqual([
			["inbox:pick", "인박스", "자료"],
		]);
	});
});
