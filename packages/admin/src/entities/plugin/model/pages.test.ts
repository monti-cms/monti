import { describe, expect, it } from "vitest";
import { resolvePluginPages, resolvePluginToolsTabs } from "./pages.ts";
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

	it("페이지가 없는 플러그인을 건너뛰고 콜론이 포함된 서로 다른 플러그인·페이지 쌍을 충돌 없이 구분한다", () => {
		const plugins: PluginSpec[] = [
			{ name: "status-only" },
			{ name: "release", pages: [{ id: "qa:today", label: "오늘 QA" }] },
			{ name: "release:qa", pages: [{ id: "today", label: "QA 오늘" }] },
		];
		const resolved = resolvePluginPages(plugins);
		expect(resolved.map(({ plugin, id }) => [plugin, id])).toEqual([
			["release", "qa:today"],
			["release:qa", "today"],
		]);
		expect(resolved[0]?.routeKey).not.toBe(resolved[1]?.routeKey);
	});

	it("단독 UTF-16 surrogate처럼 인코딩할 수 없는 페이지 ID만 제외하고 정상 페이지는 유지한다", () => {
		const plugins: PluginSpec[] = [
			{
				name: "mixed",
				pages: [
					{ id: "bad\uD800id", label: "깨진 ID" },
					{ id: "ok", label: "정상" },
				],
			},
			{ name: "bad\uD800plugin", pages: [{ id: "ok", label: "깨진 플러그인" }] },
		];
		expect(resolvePluginPages(plugins).map(({ key, label }) => [key, label])).toEqual([["mixed:ok", "정상"]]);
	});
});

describe("도구 화면 플러그인 탭", () => {
	it("ADM-PLG-27 등록된 플러그인의 도구 탭을 등록 순서대로 추리고 겹치는 항목은 먼저 등록한 것만 남긴다", () => {
		const plugins: PluginSpec[] = [
			{
				name: "transfer",
				toolsTabs: [
					{ id: "data", label: "데이터 1" },
					{ id: "data", label: "데이터 2" },
				],
			},
			{ name: "seo", toolsTabs: [{ id: "audit", label: "SEO 점검" }] },
			{ name: "transfer", toolsTabs: [{ id: "extra", label: "추가 탭" }] },
		];
		const resolved = resolvePluginToolsTabs(plugins);
		// ADM-PLG-27.1
		expect(resolved.map(({ key, label }) => [key, label])).toEqual([
			["transfer:data", "데이터 1"],
			["seo:audit", "SEO 점검"],
		]);
		// ADM-PLG-27.2
		expect(resolved.some((item) => item.key === "transfer:extra")).toBe(false);
	});

	it("ADM-PLG-28 주소에 쓸 수 없거나 내장 도구 이름과 겹치는 플러그인 도구 탭은 제외된다", () => {
		const plugins: PluginSpec[] = [
			{ name: "", toolsTabs: [{ id: "ok", label: "빈 플러그인" }] },
			{ name: "@monti-cms/transfer", toolsTabs: [{ id: "data", label: "슬래시 플러그인" }] },
			{ name: "bad\\name", toolsTabs: [{ id: "data", label: "역슬래시 플러그인" }] },
			{ name: "has space", toolsTabs: [{ id: "data", label: "공백 플러그인" }] },
			{ name: "ctrl\x00name", toolsTabs: [{ id: "data", label: "제어문자 플러그인" }] },
			{ name: "c1\u0085plugin", toolsTabs: [{ id: "data", label: "C1 플러그인" }] },
			{ name: ".", toolsTabs: [{ id: "data", label: "점 플러그인" }] },
			{ name: "..", toolsTabs: [{ id: "data", label: "두점 플러그인" }] },
			{ name: "bad\uD800plugin", toolsTabs: [{ id: "data", label: "대리문자 플러그인" }] },
			{ name: "keys", toolsTabs: [{ id: "extra", label: "소문자 keys" }] },
			{ name: "Keys", toolsTabs: [{ id: "extra", label: "대문자 Keys" }] },
			{ name: "templates", toolsTabs: [{ id: "extra", label: "소문자 templates" }] },
			{ name: "Templates", toolsTabs: [{ id: "extra", label: "대문자 Templates" }] },
			{
				name: "transfer",
				toolsTabs: [
					{ id: "", label: "빈 탭" },
					{ id: "a/b", label: "슬래시 탭" },
					{ id: "a\\b", label: "역슬래시 탭" },
					{ id: "a b", label: "공백 탭" },
					{ id: "ctrl\x1ftab", label: "제어문자 탭" },
					{ id: "del\x7ftab", label: "DEL 제어문자 탭" },
					{ id: "c1\u0085tab", label: "C1 NEL 탭" },
					{ id: "c1\u009ftab", label: "C1 APC 탭" },
					{ id: ".", label: "점 탭" },
					{ id: "..", label: "두점 탭" },
					{ id: "bad\uD800tab", label: "대리문자 탭" },
					{ id: "data", label: "정상 도구 탭" },
				],
			},
		];
		// ADM-PLG-28.1
		expect(resolvePluginToolsTabs(plugins).map(({ key, label }) => [key, label])).toEqual([
			["transfer:data", "정상 도구 탭"],
		]);
	});

	it("도구 탭이 없는 플러그인을 건너뛰고 콜론이 포함된 서로 다른 도구 탭 쌍을 충돌 없이 구분한다", () => {
		const plugins: PluginSpec[] = [
			{ name: "page-only", pages: [{ id: "list", label: "목록" }] },
			{ name: "alpha", toolsTabs: [{ id: "b:c", label: "첫째" }] },
			{ name: "alpha:b", toolsTabs: [{ id: "c", label: "둘째" }] },
		];
		const resolved = resolvePluginToolsTabs(plugins);
		expect(resolved.map(({ plugin, id }) => [plugin, id])).toEqual([
			["alpha", "b:c"],
			["alpha:b", "c"],
		]);
		expect(resolved[0]?.routeKey).not.toBe(resolved[1]?.routeKey);
	});
});
