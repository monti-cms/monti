import { describe, expect, it } from "vitest";
import type { ApiKey, KeyServiceInfo, Schema, Template } from "../../../data/types.ts";
import { groupKeys, pluginLabel } from "./key-groups.ts";
import {
	bodyCollectionsOf,
	filterAndSortTemplates,
	maskKeyLast4,
	toggleToolsSort,
	validateKeyForm,
} from "./tools-model.ts";

const SERVICES: readonly KeyServiceInfo[] = [
	{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
	{ service: "resend", label: "Resend", plugin: "newsletter" },
	{ service: "google", label: "Google", plugin: "@monti-cms/ai" },
];

const KEYS: readonly ApiKey[] = [
	{ id: "k1", service: "openai", name: "옛 키", last4: "1111", created_at: "2026-12-01T00:00:00.000Z" },
	{ id: "k2", service: "telegram", name: "옛 봇", last4: "2222", created_at: "2026-12-02T00:00:00.000Z" },
	{ id: "k3", service: "openai", name: "새 키", last4: "3333", created_at: "2026-12-03T00:00:00.000Z" },
	{ id: "k4", service: "slack", name: "새 봇", last4: "4444", created_at: "2026-12-04T00:00:00.000Z" },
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
	it("ADM-TLS-27 저장된 API 키를 플러그인과 서비스별로 묶고 최근 등록순으로 정렬한다", () => {
		const groups = groupKeys(SERVICES, KEYS);
		const shown = groups.plugins.map(({ plugin, services }) => [
			plugin,
			services.map(({ info, keys }) => [info.service, keys.map((key) => key.id)]),
		]);
		// ADM-TLS-27.1
		expect(shown).toEqual([
			[
				"@monti-cms/ai",
				[
					["openai", ["k3", "k1"]],
					["google", []],
				],
			],
			["newsletter", [["resend", []]]],
		]);
		// ADM-TLS-27.2
		expect(groups.orphans.map((key) => key.id)).toEqual(["k4", "k2"]);
	});

	it("플러그인 구역의 제목은 떠 있는 관리자 플러그인의 탭 라벨이고 없으면 패키지 이름이다", () => {
		const mounted = [
			{ plugin: "newsletter", label: "뉴스레터" },
			{ plugin: "ai", label: "AI" },
			{ plugin: "ai", label: "에이전트" },
		];
		const plugins = ["@monti-cms/ai", "newsletter", "@monti-cms/mail", "@other/ai"];
		expect(plugins.map((plugin) => pluginLabel(plugin, mounted))).toEqual([
			"AI",
			"뉴스레터",
			"@monti-cms/mail",
			"@other/ai",
		]);
	});

	it("등록 시각이 같은 키는 id 차례로 선다", () => {
		const same = ["b", "a"].map((id) => ({ ...KEYS[0], id })) as ApiKey[];
		expect(groupKeys([], same).orphans.map((key) => key.id)).toEqual(["a", "b"]);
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
		expect(validateKeyForm("create", { name: "", secret: "   " })).toEqual({
			ok: false,
			errors: { name: true, secret: true },
		});
		// ADM-TLS-31.2
		expect(validateKeyForm("create", { name: " 작업용 ", secret: " sk-1234 " })).toEqual({
			ok: true,
			mode: "create",
			data: { name: "작업용", secret: "sk-1234" },
		});
		const editWithoutSecret = validateKeyForm("edit", { name: " 바꾼 이름 ", secret: "   " });
		// ADM-TLS-31.3
		expect(editWithoutSecret).toStrictEqual({ ok: true, mode: "edit", data: { name: "바꾼 이름" } });
		// ADM-TLS-31.4
		expect(validateKeyForm("edit", { name: " 바꾼 이름 ", secret: " sk-9999 " })).toEqual({
			ok: true,
			mode: "edit",
			data: { name: "바꾼 이름", secret: "sk-9999" },
		});
	});

	it("보조 정렬 토글과 입력 검증이 일관되게 동작한다", () => {
		expect(bodyCollectionsOf(undefined)).toEqual([]);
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
		expect(validateKeyForm("create", { name: "", secret: "s" })).toEqual({ ok: false, errors: { name: true } });
		expect(validateKeyForm("create", { name: "n", secret: "" })).toEqual({ ok: false, errors: { secret: true } });
		expect(validateKeyForm("edit", { name: "", secret: "" })).toEqual({ ok: false, errors: { name: true } });
	});
});
