import { describe, expect, it } from "vitest";
import type { Collection } from "../../../data/types.ts";
import { collectPluginDiagnostics } from "./diagnostics.ts";
import type { AdminDiagnoseContext, PluginSpec } from "./types.ts";

const collectionSchema: Collection = { label: "글", body: true, fields: { title: { type: "text", label: "제목" } } };
const context: AdminDiagnoseContext = {
	collection: "posts",
	collectionSchema,
	entryId: "e1",
	locale: "ko",
	sourceLocale: "ko",
	slug: "hello",
	fields: { title: "안녕" },
};

const keysOf = (plugins: readonly PluginSpec[]) => collectPluginDiagnostics(plugins, context).map((item) => item.key);

describe("글쓰기 진단 모으기", () => {
	it("ADM-PLG-8 등록된 플러그인들의 글쓰기 진단을 등록 순서대로 수집한다", () => {
		const plugins: PluginSpec[] = [
			{ name: "seo", diagnoseEntry: () => [{ id: "summary", label: "요약이 비어 있어요" }] },
			{ name: "style", diagnoseEntry: (ctx) => [{ id: "title", label: `제목 ${ctx.fields.title}` }] },
		];
		// ADM-PLG-8.1
		expect(collectPluginDiagnostics(plugins, context).map(({ key, plugin, label }) => [key, plugin, label])).toEqual([
			["seo:summary", "seo", "요약이 비어 있어요"],
			["style:title", "style", "제목 안녕"],
		]);
	});

	it("ADM-PLG-10 글쓰기 진단 함수에서 오류가 나면 그 플러그인만 건너뛴다", () => {
		const plugins: PluginSpec[] = [
			{
				name: "broken",
				diagnoseEntry: () => {
					throw new Error("진단 오류");
				},
			},
			{ name: "seo", diagnoseEntry: () => [{ id: "summary", label: "요약" }] },
		];
		// ADM-PLG-10.1
		expect(keysOf(plugins)).toEqual(["seo:summary"]);
	});

	it("플러그인 이름이나 진단 id가 겹치면 먼저 온 것만 남기고, 진단이 없는 플러그인은 건너뛴다", () => {
		const plugins: PluginSpec[] = [
			{ name: "deploy" },
			{
				name: "seo",
				diagnoseEntry: () => [
					{ id: "dup", label: "첫째" },
					{ id: "dup", label: "둘째" },
				],
			},
			{ name: "seo", diagnoseEntry: () => [{ id: "other", label: "셋째" }] },
		];
		expect(collectPluginDiagnostics(plugins, context).map(({ key, label }) => [key, label])).toEqual([
			["seo:dup", "첫째"],
		]);
	});
});
