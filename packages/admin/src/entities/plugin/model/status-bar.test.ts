import { describe, expect, it } from "vitest";
import { reorderStatusBarKeys, resolveStatusBarItems } from "./status-bar.ts";
import type { AdminPluginContext, PluginSpec } from "./types.ts";

const context: AdminPluginContext = { screen: "list", collection: "posts", locale: "ko" };

const plugin = (name: string, items: PluginSpec["statusBar"]): PluginSpec => ({ name, statusBar: items });
const keysOf = (plugins: readonly PluginSpec[], savedOrder?: readonly string[], savedHidden?: readonly string[]) =>
	resolveStatusBarItems(plugins, context, savedOrder, savedHidden).map((item) => item.key);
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

	it("ADM-PLG-31 사용자가 숨긴 상태 줄 항목은 화면 조건이 참이어도 상태 줄에서 제외된다", () => {
		const plugins = [
			plugin("deploy", [{ id: "main", label: "배포" }]),
			plugin("seo", [{ id: "main", label: "SEO" }]),
			plugin("stats", [{ id: "main", label: "통계" }]),
		];
		// ADM-PLG-31.1
		expect(keysOf(plugins, [], ["seo:main", "gone:old"])).toEqual(["deploy:main", "stats:main"]);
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
