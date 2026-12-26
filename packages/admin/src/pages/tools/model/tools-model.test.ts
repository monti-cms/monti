import { describe, expect, it } from "vitest";
import type { ApiKey, Schema, Template } from "../../../data/types.ts";
import {
	bodyCollectionsOf,
	filterAndSortTemplates,
	maskKeyLast4,
	sortApiKeys,
	toggleToolsSort,
	validateKeyCheckInput,
	validateKeyForm,
} from "./tools-model.ts";

const KEYS: readonly ApiKey[] = [
	{ id: "k1", service: "openai", name: "나중 이름", last4: "1111", created_at: "2026-12-01T00:00:00.000Z" },
	{ id: "k2", service: "anthropic", name: "가운데 이름", last4: "2222", created_at: "2026-12-03T00:00:00.000Z" },
	{ id: "k3", service: "google", name: "다름 이름", last4: "3333", created_at: "2026-12-02T00:00:00.000Z" },
];

const SCHEMA: Schema = {
	locales: ["ko"],
	collections: {
		posts: { label: "글", body: true, fields: {} },
		tags: { label: "태그", body: false, fields: {} },
		notes: { label: "노트", body: true, fields: {} },
	},
};

const TEMPLATES: readonly Template[] = [
	{
		id: "t1",
		collection: "posts",
		name: "공지 틀",
		content: { blocks: [] },
		created_at: "2026-12-01T00:00:00.000Z",
		updated_at: "2026-12-01T00:00:00.000Z",
	},
	{
		id: "t2",
		collection: "posts",
		name: "Review Draft",
		content: { blocks: [] },
		created_at: "2026-12-01T00:00:00.000Z",
		updated_at: "2026-12-03T00:00:00.000Z",
	},
	{
		id: "t3",
		collection: "notes",
		name: "review note",
		content: { blocks: [] },
		created_at: "2026-12-01T00:00:00.000Z",
		updated_at: "2026-12-02T00:00:00.000Z",
	},
];

describe("도구 화면 순수 계산", () => {
	it("ADM-TLS-27 API 키 목록을 이름·서비스·등록일 기준으로 정렬한다", () => {
		// ADM-TLS-27.1
		expect(sortApiKeys(KEYS, "created_at", "desc").map((item) => item.id)).toEqual(["k2", "k3", "k1"]);
		// ADM-TLS-27.2
		expect([
			sortApiKeys(KEYS, "name", "asc").map((item) => item.id),
			sortApiKeys(KEYS, "service", "asc").map((item) => item.id),
		]).toEqual([
			["k2", "k1", "k3"],
			["k2", "k3", "k1"],
		]);
	});

	it("ADM-TLS-28 저장된 API 키의 끝 네 자리를 가림 기호 뒤에 붙인다", () => {
		// ADM-TLS-28.1
		expect(maskKeyLast4("a1F9")).toBe("••••a1F9");
	});

	it("ADM-TLS-29 스키마에서 본문이 있는 컬렉션만 순서대로 추린다", () => {
		// ADM-TLS-29.1
		expect(bodyCollectionsOf(SCHEMA)).toEqual(["posts", "notes"]);
	});

	it("ADM-TLS-30 템플릿 목록을 컬렉션과 이름 검색어로 거르고 정렬한다", () => {
		const filtered = filterAndSortTemplates(TEMPLATES, {
			collection: "posts",
			search: "review",
			sort: "updated_at",
			order: "desc",
			collectionLabel: (key) => SCHEMA.collections[key]?.label ?? key,
		});
		// ADM-TLS-30.1
		expect(filtered.map((item) => item.id)).toEqual(["t2"]);
	});

	it("ADM-TLS-31 API 키 입력값을 검증하고 수정 시 빈 비밀 키는 요청에서 생략한다", () => {
		// ADM-TLS-31.1
		expect(validateKeyForm("create", { service: " ", name: "", secret: "   " })).toEqual({
			ok: false,
			errors: { service: true, name: true, secret: true },
		});
		// ADM-TLS-31.2
		expect(validateKeyForm("create", { service: " openai ", name: " 작업용 ", secret: " sk-1234 " })).toEqual({
			ok: true,
			mode: "create",
			data: { service: "openai", name: "작업용", secret: "sk-1234" },
		});
		const editWithoutSecret = validateKeyForm("edit", { service: "", name: " 바꾼 이름 ", secret: "   " });
		// ADM-TLS-31.3
		expect(editWithoutSecret.ok && editWithoutSecret.mode === "edit" && "secret" in editWithoutSecret.data).toBe(false);
		// ADM-TLS-31.4
		expect(validateKeyForm("edit", { service: "", name: " 바꾼 이름 ", secret: " sk-9999 " })).toEqual({
			ok: true,
			mode: "edit",
			data: { name: "바꾼 이름", secret: "sk-9999" },
		});
	});

	it("보조 정렬 토글과 저장 전 연결 확인 입력 검증이 일관되게 동작한다", () => {
		expect(bodyCollectionsOf(undefined)).toEqual([]);
		expect(
			sortApiKeys(
				[
					{ id: "b", service: "openai", name: "키 10", last4: "0001", created_at: "2026-12-01T00:00:00.000Z" },
					{ id: "a", service: "openai", name: "키 2", last4: "0002", created_at: "2026-12-01T00:00:00.000Z" },
				],
				"created_at",
				"asc",
			).map((item) => item.id),
		).toEqual(["a", "b"]);
		expect(
			sortApiKeys(
				[
					{ id: "b", service: "openai", name: "키 10", last4: "0001", created_at: "2026-12-01T00:00:00.000Z" },
					{ id: "a", service: "openai", name: "키 2", last4: "0002", created_at: "2026-12-01T00:00:00.000Z" },
				],
				"name",
				"asc",
			).map((item) => item.id),
		).toEqual(["a", "b"]);
		expect(
			filterAndSortTemplates(TEMPLATES, {
				collection: null,
				search: "  REVIEW  ",
				sort: "updated_at",
				order: "asc",
				collectionLabel: (key) => SCHEMA.collections[key]?.label ?? key,
			}).map((item) => item.id),
		).toEqual(["t3", "t2"]);
		expect(
			filterAndSortTemplates(TEMPLATES, {
				collection: null,
				search: "",
				sort: "collection",
				order: "asc",
				collectionLabel: (key) => SCHEMA.collections[key]?.label ?? key,
			}).map((item) => item.id),
		).toEqual(["t1", "t2", "t3"]);
		expect(
			filterAndSortTemplates(TEMPLATES, {
				collection: null,
				search: "",
				sort: "name",
				order: "desc",
				collectionLabel: (key) => SCHEMA.collections[key]?.label ?? key,
			}).map((item) => item.id),
		).toEqual(["t3", "t2", "t1"]);
		expect(toggleToolsSort({ sort: "created_at", order: "desc" }, "created_at", "created_at")).toEqual({
			sort: "created_at",
			order: "asc",
		});
		expect(toggleToolsSort({ sort: "created_at", order: "asc" }, "created_at", "created_at")).toEqual({
			sort: "created_at",
			order: "desc",
		});
		expect(toggleToolsSort({ sort: "created_at", order: "desc" }, "name", "created_at")).toEqual({
			sort: "name",
			order: "asc",
		});
		expect(toggleToolsSort({ sort: "name", order: "asc" }, "created_at", "created_at")).toEqual({
			sort: "created_at",
			order: "desc",
		});
		expect(validateKeyForm("create", { service: "", name: "n", secret: "s" })).toEqual({
			ok: false,
			errors: { service: true },
		});
		expect(validateKeyForm("create", { service: "openai", name: "", secret: "s" })).toEqual({
			ok: false,
			errors: { name: true },
		});
		expect(validateKeyForm("create", { service: "openai", name: "n", secret: "" })).toEqual({
			ok: false,
			errors: { secret: true },
		});
		expect(validateKeyForm("edit", { service: "", name: "", secret: "" })).toEqual({
			ok: false,
			errors: { name: true },
		});
		expect(validateKeyCheckInput({ service: " ", secret: "sk-1" })).toEqual({
			ok: false,
			errors: { service: true },
		});
		expect(validateKeyCheckInput({ service: "openai", secret: " " })).toEqual({
			ok: false,
			errors: { secret: true },
		});
		expect(validateKeyCheckInput({ service: " openai ", secret: " sk-1 " })).toEqual({
			ok: true,
			data: { service: "openai", secret: "sk-1" },
		});
	});
});
