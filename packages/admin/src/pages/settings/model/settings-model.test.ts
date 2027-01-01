import { describe, expect, it } from "vitest";
import type { Field } from "../../../data/types.ts";
import { filterLanguageOptions, localeDisplayName, localeLabel, validateNewLocale } from "./language-options.ts";
import {
	addLocale,
	describeCollectionFields,
	makeSourceLocale,
	mergeLocales,
	moveLocale,
	removeLocale,
} from "./settings-model.ts";

const valid = (code: string) => JSON.stringify({ ok: true, code });
const INVALID = JSON.stringify({ ok: false, reason: "invalid" });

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

	it("ADM-SET-115 언어 충돌 3-way 병합은 보조 언어 상대 순서와 서버 증감을 함께 보존하고 서버 원문 변경과 사용자 제거가 충돌하면 서버 원문을 유지한다", () => {
		const reordered = mergeLocales(["ko", "en", "ja", "fr"], { base: ["ko", "en", "ja"], mine: ["ko", "ja", "en"] });
		// ADM-SET-115.1
		expect(reordered.locales).toEqual(["ko", "ja", "en", "fr"]);
		const contested = mergeLocales(["en", "ko", "ja"], { base: ["ko", "en", "ja"], mine: ["ja", "ko"] });
		// ADM-SET-115.2
		expect(contested).toEqual({ locales: ["en", "ja", "ko"], sourceConflict: true });
		const removed = mergeLocales(["ko"], { base: ["ko", "en"], mine: ["ko", "en", "ja"] });
		// ADM-SET-115.3
		expect(removed.locales).toEqual(["ko", "ja"]);
	});

	it("회귀: 원문으로 정한 언어를 서버가 뺐으면 원문을 서버의 것으로 두고, 서버가 그대로면 내가 정한 원문을 따른다", () => {
		const base = ["ko", "en", "ja"];
		expect([
			mergeLocales(["ko", "en"], { base, mine: ["ja", "en"] }),
			mergeLocales(["ko", "en", "ja", "fr"], { base, mine: ["ja", "ko", "en"] }),
			mergeLocales(["en", "ko", "ja"], { base, mine: ["ko", "ja", "en"] }),
			mergeLocales(["ko", "en", "FR"], { base: ["ko", "en"], mine: ["ko", "en", "fr"] }),
		]).toEqual([
			{ locales: ["ko", "en"], sourceConflict: false },
			{ locales: ["ja", "ko", "en", "fr"], sourceConflict: false },
			{ locales: ["en", "ko", "ja"], sourceConflict: false },
			{ locales: ["ko", "en", "FR"], sourceConflict: false },
		]);
	});

	it("회귀: 충돌 뒤 합친 언어는 표기만 다른 것을 하나로 모으고 서버에 저장된 표기를 쓴다", () => {
		const merge = (latest: string[], base: string[], mine: string[]) => mergeLocales(latest, { base, mine }).locales;
		expect([
			merge(["ko", "he", "iw"], ["ko"], ["ko", "ja"]),
			merge(["ko", "EN"], ["ko"], ["ko", "en"]),
			merge(["ko", "EN"], ["ko"], ["en", "ko"]),
			merge(["KO", "en"], ["ko", "en"], ["en", "ko"]),
			merge(["ko", "he", "iw", "ja"], ["ko", "he", "iw"], ["ko", "iw"]),
		]).toEqual([
			["ko", "ja", "he"],
			["ko", "EN"],
			["EN", "ko"],
			["en", "KO"],
			["ko", "iw", "ja"],
		]);
	});

	it("ADM-SET-32 비어 있거나 공백만 있는 언어 코드는 거절하고 정상 BCP-47 코드는 공백 정리와 대소문자 정규화를 적용한다", () => {
		const existing = ["ko", "en-US"];
		// ADM-SET-32.1
		expect(["", "   "].map((raw) => validateNewLocale(raw, existing))).toEqual([
			{ ok: false, reason: "empty" },
			{ ok: false, reason: "empty" },
		]);
		// ADM-SET-32.2
		expect(["  ja  ", "  zh-hant-tw  "].map((raw) => validateNewLocale(raw, existing))).toEqual([
			{ ok: true, code: "ja" },
			{ ok: true, code: "zh-Hant-TW" },
		]);
	});

	it("ADM-SET-44 표준 기본 BCP-47 형식이 아닌 언어 코드와 양방향 정규화 중복 코드는 거절하고 기존 비표준 코드에도 깨지지 않는다", () => {
		const listA = ["ko", "en-US", "he-IL", "ko_KR"];
		const listB = ["ko", "iw-IL", "ko_KR"];
		const malformed = [
			"??",
			"한국어",
			"a",
			"123",
			"ko_KR",
			"en-US-u-ca-gregory",
			"ko-x-custom",
			"ko\n",
			"fr / 1",
			"a\\b",
		];
		// ADM-SET-44.1
		expect(malformed.filter((raw) => JSON.stringify(validateNewLocale(raw, listA)) !== INVALID)).toEqual([]);
		// ADM-SET-44.2
		expect([
			validateNewLocale("EN-us", listA),
			validateNewLocale("iw-IL", listA),
			validateNewLocale("he-IL", listB),
			validateNewLocale("ja", listA),
		]).toEqual([
			{ ok: false, reason: "duplicate" },
			{ ok: false, reason: "duplicate" },
			{ ok: false, reason: "duplicate" },
			{ ok: true, code: "ja" },
		]);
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
		]).toEqual([
			{ ok: false, reason: "invalid" },
			{ ok: false, reason: "invalid" },
			{ ok: false, reason: "invalid" },
		]);
		expect(makeSourceLocale(["ko", "en"], "ko")).toEqual(["ko", "en"]);
		expect(makeSourceLocale(["ko", "en"], "missing")).toEqual(["ko", "en"]);
		expect(removeLocale(["ko", "en"], "ko")).toEqual(["ko", "en"]);
		expect(removeLocale(["ko", "en"], "missing")).toEqual(["ko", "en"]);
	});
});

describe("언어 추가 후보", () => {
	it("ADM-SET-107 언어 검색 필터는 한국어와 영어 이름과 지역 변형 코드로 후보를 찾고 기존 비표준 코드가 있어도 안전하게 등록된 언어를 제외한다", () => {
		const existing = ["ko", "en-US", "ko_KR"];
		const codes = (query: string) => filterLanguageOptions(query, existing, "ko").map(({ code }) => code);
		// ADM-SET-107.1
		expect([
			filterLanguageOptions("일본", existing, "ko"),
			codes("브라질").includes("pt-BR"),
			codes("japan").includes("ja"),
		]).toEqual([[{ code: "ja", name: "일본어" }], true, true]);
		// ADM-SET-107.2
		expect(codes("en-us")).toEqual([]);
	});

	it("회귀: 후보는 모두 추가할 수 있는 표준 표기이고 겹치지 않으며 이름이 있다", () => {
		const options = filterLanguageOptions("", [], "ko");
		expect(options.filter(({ code }) => JSON.stringify(validateNewLocale(code, [])) !== valid(code))).toEqual([]);
		expect(new Set(options.map(({ code }) => code)).size).toBe(options.length);
		expect(options.filter(({ code, name }) => code === name)).toEqual([]);
		expect(localeDisplayName("ko_KR", "ko")).toBeNull();
	});

	it("회귀: 언어는 이름과 코드를 함께 쓰고 이름을 모르는 코드는 코드만 쓴다", () => {
		expect(["ja", "ko_KR"].map((code) => localeLabel(code, "ko"))).toEqual(["일본어 (ja)", "ko_KR"]);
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
