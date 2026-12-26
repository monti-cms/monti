import { describe, expect, it } from "vitest";
import { resolvePluginPages } from "./pages.ts";
import type { PluginSpec } from "./types.ts";

describe("사이드바 플러그인 페이지", () => {
	it("ADM-PLG-17 등록된 플러그인의 사이드바 페이지를 등록 순서대로 추리고 겹치는 항목은 먼저 등록한 것만 남긴다", () => {
		const plugins: PluginSpec[] = [
			{
				name: "inbox",
				pages: [
					{ id: "list", label: "받은함" },
					{ id: "list", label: "중복 받은함" },
				],
			},
			{ name: "analytics", pages: [{ id: "overview", label: "통계" }] },
			{ name: "inbox", pages: [{ id: "dup", label: "나중 플러그인" }] },
		];
		// ADM-PLG-17.1
		expect(resolvePluginPages(plugins).map(({ key, label }) => [key, label])).toEqual([
			["inbox:list", "받은함"],
			["analytics:overview", "통계"],
		]);
	});

	it("ADM-PLG-20 주소에 쓸 수 없는 이름의 플러그인 페이지는 메뉴에서 제외된다", () => {
		const plugins: PluginSpec[] = [
			{ name: "", pages: [{ id: "ok", label: "빈 플러그인" }] },
			{ name: "@monti-cms/inbox", pages: [{ id: "list", label: "슬래시 플러그인" }] },
			{ name: "bad\\name", pages: [{ id: "list", label: "역슬래시 플러그인" }] },
			{ name: "has space", pages: [{ id: "list", label: "공백 플러그인" }] },
			{ name: ".", pages: [{ id: "list", label: "점 플러그인" }] },
			{ name: "..", pages: [{ id: "list", label: "두점 플러그인" }] },
			{
				name: "seo.tools",
				pages: [
					{ id: "", label: "빈 페이지" },
					{ id: "a/b", label: "슬래시 페이지" },
					{ id: "a\\b", label: "역슬래시 페이지" },
					{ id: "a b", label: "공백 페이지" },
					{ id: ".", label: "점 페이지" },
					{ id: "..", label: "두점 페이지" },
					{ id: "audit", label: "정상 페이지" },
				],
			},
		];
		// ADM-PLG-20.1
		expect(resolvePluginPages(plugins).map(({ key, label }) => [key, label])).toEqual([
			["seo.tools:audit", "정상 페이지"],
		]);
	});
});
