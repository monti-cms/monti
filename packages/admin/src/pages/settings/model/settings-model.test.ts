import { describe, expect, it } from "vitest";
import type { Field } from "../../../data/types.ts";
import type { PluginSpec } from "../../../entities/plugin/model/types.ts";
import {
	addLocale,
	describeCollectionFields,
	listAdminStatusBarTools,
	makeSourceLocale,
	moveLocale,
	moveStatusBarTool,
	removeLocale,
	toggleStatusBarTool,
	validateNewLocale,
} from "./settings-model.ts";

describe("설정 언어 목록 계산", () => {
	it("ADM-SET-29 언어 목록에 새 언어를 추가하면 원본을 바꾸지 않고 끝에 더한 새 목록을 돌려준다", () => {
		const locales = ["ko", "en"];
		const next = addLocale(locales, "ja");
		// ADM-SET-29.1
		expect(next).toEqual(["ko", "en", "ja"]);
		// ADM-SET-29.2
		expect(locales).toEqual(["ko", "en"]);
	});

	it("ADM-SET-40 보조 언어의 순서를 옮기면 첫 번째 원문 언어 자리는 고정한 채 새 목록을 돌려준다", () => {
		const locales = ["ko", "en", "ja"];
		const next = moveLocale(locales, "ja", -1);
		// ADM-SET-40.1
		expect(next).toEqual(["ko", "ja", "en"]);
		// ADM-SET-40.2
		expect(locales).toEqual(["ko", "en", "ja"]);
	});

	it("ADM-SET-41 다른 언어를 원문으로 정하면 해당 언어를 맨 앞으로 옮긴 새 목록을 돌려준다", () => {
		const locales = ["ko", "en", "ja"];
		const next = makeSourceLocale(locales, "ja");
		// ADM-SET-41.1
		expect(next).toEqual(["ja", "ko", "en"]);
		// ADM-SET-41.2
		expect(locales).toEqual(["ko", "en", "ja"]);
	});

	it("ADM-SET-42 언어를 빼면 해당 언어만 제외한 새 목록을 돌려준다", () => {
		const locales = ["ko", "en", "ja"];
		const next = removeLocale(locales, "en");
		// ADM-SET-42.1
		expect(next).toEqual(["ko", "ja"]);
		// ADM-SET-42.2
		expect(locales).toEqual(["ko", "en", "ja"]);
	});

	it("ADM-SET-32 비어 있거나 공백만 있는 언어 코드는 거절하고 정상 코드는 앞뒤 공백을 정리한다", () => {
		const existing = ["ko", "en-US"];
		// ADM-SET-32.1
		expect([validateNewLocale("", existing), validateNewLocale("   ", existing)]).toEqual([
			{ ok: false, reason: "empty" },
			{ ok: false, reason: "empty" },
		]);
		// ADM-SET-32.2
		expect(validateNewLocale("  ja  ", existing)).toEqual({ ok: true, code: "ja" });
	});

	it("ADM-SET-44 제어 문자나 공백·슬래시가 든 언어 코드와 대소문자 무시 중복 코드는 거절한다", () => {
		const existing = ["ko", "en-US"];
		// ADM-SET-44.1
		expect([
			validateNewLocale("ko\n", existing),
			validateNewLocale("fr / 1", existing),
			validateNewLocale("a\\b", existing),
		]).toEqual([
			{ ok: false, reason: "invalid" },
			{ ok: false, reason: "invalid" },
			{ ok: false, reason: "invalid" },
		]);
		// ADM-SET-44.2
		expect(validateNewLocale("EN-us", existing)).toEqual({ ok: false, reason: "duplicate" });
	});

	it("ADM-SET-33 언어가 하나뿐이면 빼기 요청을 무시하고 첫 언어 이동이나 범위 밖 이동도 기존 목록을 유지한다", () => {
		// ADM-SET-33.1
		expect(removeLocale(["ko"], "ko")).toEqual(["ko"]);
		// ADM-SET-33.2
		expect([
			moveLocale(["ko", "en"], "ko", 1),
			moveLocale(["ko", "en"], "en", -1),
			moveLocale(["ko", "en"], "en", 1),
			moveLocale(["ko", "en"], "missing", 1),
		]).toEqual([
			["ko", "en"],
			["ko", "en"],
			["ko", "en"],
			["ko", "en"],
		]);
	});

	it("회귀: 제어 문자 경계(0x1f·0x7f·0x9f)와 없는 언어의 원문·빼기 요청을 안전하게 처리한다", () => {
		expect([
			validateNewLocale("ko\u001f", ["ko"]),
			validateNewLocale("ko\u007f", ["ko"]),
			validateNewLocale("ko\u009f", ["ko"]),
			validateNewLocale("한국어", ["ko"]),
		]).toEqual([
			{ ok: false, reason: "invalid" },
			{ ok: false, reason: "invalid" },
			{ ok: false, reason: "invalid" },
			{ ok: true, code: "한국어" },
		]);
		expect(makeSourceLocale(["ko", "en"], "ko")).toEqual(["ko", "en"]);
		expect(makeSourceLocale(["ko", "en"], "missing")).toEqual(["ko", "en"]);
		expect(removeLocale(["ko", "en"], "ko")).toEqual(["ko", "en"]);
		expect(removeLocale(["ko", "en"], "missing")).toEqual(["ko", "en"]);
	});
});

describe("상태 줄 도구 개인 설정 계산", () => {
	const plugins: PluginSpec[] = [
		{ name: "deploy", statusBar: [{ id: "main", label: "배포" }] },
		{ name: "seo", statusBar: [{ id: "main", label: "SEO" }] },
		{ name: "stats", statusBar: [{ id: "main", label: "통계" }] },
	];

	it("ADM-SET-30 저장된 순서와 숨김 설정을 합쳐 관리자 탭의 상태 줄 도구 목록을 정리한다", () => {
		const list = listAdminStatusBarTools(plugins, {
			order: ["seo:main", "gone:old"],
			hidden: ["stats:main", "gone:old"],
		});
		// ADM-SET-30.1
		expect(list.map((item) => item.key)).toEqual(["seo:main", "deploy:main", "stats:main"]);
		// ADM-SET-30.2
		expect(list.map((item) => item.visible)).toEqual([true, true, false]);
	});

	it("ADM-SET-43 상태 줄 도구의 순서를 옮기고 표시를 전환하면 새 개인 설정 객체를 돌려준다", () => {
		const keys = ["seo:main", "deploy:main", "stats:main"];
		const prefs = { order: ["seo:main", "deploy:main"], hidden: ["stats:main"] };
		const moved = moveStatusBarTool(keys, prefs, "deploy:main", -1);
		const toggled = toggleStatusBarTool(moved, "stats:main", true);
		// ADM-SET-43.1
		expect(moved.order).toEqual(["deploy:main", "seo:main", "stats:main"]);
		// ADM-SET-43.2
		expect(toggled.hidden).toEqual([]);
	});

	it("편집기 전체 화면 모드 단추도 상태 줄 도구로 함께 정리한다", () => {
		const withView: PluginSpec[] = [
			{
				name: "revisions",
				statusBar: [{ id: "main", label: "팝업" }],
				editorViews: [{ id: "history", label: "이력" }],
			},
			{ name: "seo", editorViews: [{ id: "main", label: "SEO" }] },
		];
		const list = listAdminStatusBarTools(withView, { order: ["seo:main"], hidden: ["revisions:history"] });
		expect(list.map(({ key, label, visible }) => [key, label, visible])).toEqual([
			["seo:main", "SEO", true],
			["revisions:main", "팝업", true],
			["revisions:history", "이력", false],
		]);
	});

	it("회귀: 함수형·오류 상태 줄 라벨, 상태 줄 없는 플러그인, 범위 밖 이동과 중복 숨김을 안전하게 처리한다", () => {
		const mixed: PluginSpec[] = [
			{ name: "empty" },
			{
				name: "dyn",
				statusBar: [
					{ id: "ok", label: (ctx) => `라벨:${ctx.screen}` },
					{
						id: "broken",
						label: () => {
							throw new Error("boom");
						},
					},
				],
			},
		];
		const list = listAdminStatusBarTools(mixed, { order: [], hidden: [] });
		expect(list.map((item) => ({ key: item.key, label: item.label }))).toEqual([
			{ key: "dyn:ok", label: "라벨:other" },
			{ key: "dyn:broken", label: "broken" },
		]);
		const keys = ["a:1", "b:1"];
		const basePrefs = { order: ["a:1"], hidden: ["b:1"] };
		expect(moveStatusBarTool(keys, basePrefs, "a:1", -1)).toEqual(basePrefs);
		expect(moveStatusBarTool(keys, basePrefs, "b:1", 1)).toEqual(basePrefs);
		expect(moveStatusBarTool(keys, basePrefs, "missing:1", 1)).toEqual(basePrefs);
		expect(toggleStatusBarTool(basePrefs, "a:1", false)).toEqual({ order: ["a:1"], hidden: ["b:1", "a:1"] });
		expect(toggleStatusBarTool(basePrefs, "b:1", false)).toEqual({ order: ["a:1"], hidden: ["b:1"] });
	});
});

describe("컬렉션 필드 읽기 요약", () => {
	it("ADM-SET-31 8종 필드의 세부 속성과 조건부 분기 하위 필드를 읽기용 요약 정보로 정리한다", () => {
		const fields: Record<string, Field> = {
			title: { type: "text", label: "제목", required: true, max: 80 },
			views: { type: "number", label: "조회수" },
			pinned: { type: "boolean", label: "상단 고정" },
			publishedOn: { type: "date", label: "발행일" },
			category: { type: "select", label: "카테고리", options: ["a", "b"], many: true },
			gallery: { type: "media", label: "갤러리", many: true },
			tags: { type: "relation", label: "태그", to: "tags", many: true },
			hero: {
				type: "conditional",
				label: "히어로",
				required: true,
				options: {
					image: { fields: { image: { type: "media", label: "이미지", required: true } } },
					quote: { fields: { text: { type: "text", label: "인용문", max: 200 } } },
				},
			},
		};
		const described = describeCollectionFields(fields);
		// ADM-SET-31.1
		expect(
			described.map(({ key, type, required, max, options, many, to }) => ({
				key,
				type,
				required,
				max,
				options,
				many,
				to,
			})),
		).toEqual([
			{ key: "title", type: "text", required: true, max: 80, options: undefined, many: undefined, to: undefined },
			{
				key: "views",
				type: "number",
				required: false,
				max: undefined,
				options: undefined,
				many: undefined,
				to: undefined,
			},
			{
				key: "pinned",
				type: "boolean",
				required: false,
				max: undefined,
				options: undefined,
				many: undefined,
				to: undefined,
			},
			{
				key: "publishedOn",
				type: "date",
				required: false,
				max: undefined,
				options: undefined,
				many: undefined,
				to: undefined,
			},
			{
				key: "category",
				type: "select",
				required: false,
				max: undefined,
				options: ["a", "b"],
				many: true,
				to: undefined,
			},
			{ key: "gallery", type: "media", required: false, max: undefined, options: undefined, many: true, to: undefined },
			{ key: "tags", type: "relation", required: false, max: undefined, options: undefined, many: true, to: "tags" },
			{
				key: "hero",
				type: "conditional",
				required: true,
				max: undefined,
				options: ["image", "quote"],
				many: undefined,
				to: undefined,
			},
		]);
		// ADM-SET-31.2
		expect(
			described
				.find((item) => item.key === "hero")
				?.branches?.map((branch) => ({
					name: branch.name,
					fields: branch.fields.map((sub) => ({ key: sub.key, type: sub.type, max: sub.max, required: sub.required })),
				})),
		).toEqual([
			{ name: "image", fields: [{ key: "image", type: "media", max: undefined, required: true }] },
			{ name: "quote", fields: [{ key: "text", type: "text", max: 200, required: false }] },
		]);
	});
});
