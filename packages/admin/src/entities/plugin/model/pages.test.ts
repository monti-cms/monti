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
