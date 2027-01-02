import { describe, expect, it } from "vitest";
import type { ApiKey, KeyServiceInfo, Schema, Template } from "../../../data/types.ts";
import { validateKeyCheck, validateKeyForm } from "./key-form.ts";
import { groupKeys, keyProvider, pluginLabel } from "./key-groups.ts";
import { bodyCollectionsOf, filterAndSortTemplates, maskKeyLast4, toggleToolsSort } from "./tools-model.ts";

const SERVICES: readonly KeyServiceInfo[] = [
	{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
	{ service: "resend", label: "Resend", plugin: "newsletter" },
	{ service: "google", label: "Google", plugin: "@monti-cms/ai" },
];

const COMPATIBLE: KeyServiceInfo = {
	service: "openai-compatible",
	label: "OpenAI 호환",
	plugin: "@monti-cms/ai",
	baseUrl: true,
};

const KEYS: readonly ApiKey[] = (
	[
		{ id: "k1", service: "openai", name: "옛 키", last4: "1111", created_at: "2026-12-01T00:00:00.000Z" },
		{ id: "k2", service: "telegram", name: "옛 봇", last4: "2222", created_at: "2026-12-02T00:00:00.000Z" },
		{ id: "k3", service: "openai", name: "새 키", last4: "3333", created_at: "2026-12-03T00:00:00.000Z" },
		{ id: "k4", service: "slack", name: "새 봇", last4: "4444", created_at: "2026-12-04T00:00:00.000Z" },
		{ id: "k5", service: "google", name: "중간 키", last4: "5555", created_at: "2026-12-02T12:00:00.000Z" },
	] as const
).map((key) => ({ ...key, base_url: null }));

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
	it("ADM-TLS-27 저장된 API 키를 플러그인별로 묶고 서비스와 관계없이 최근 등록순으로 정렬한다", () => {
		const groups = groupKeys(SERVICES, KEYS);
		const shown = groups.plugins.map(({ plugin, services, keys }) => [
			plugin,
			services.map((info) => info.service),
			keys.map((key) => key.id),
		]);
		// ADM-TLS-27.1
		expect(shown).toEqual([
			["@monti-cms/ai", ["openai", "google"], ["k3", "k5", "k1"]],
			["newsletter", ["resend"], []],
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

	it("키의 공급자는 API 주소의 호스트, 서비스 이름, 식별자 차례로 정하고 이름이 겹치는 서비스에는 식별자를 붙인다", () => {
		const twins = ["mail-a", "mail-b"].map((service) => ({ service, label: "메일", plugin: "newsletter" }));
		const services = [...SERVICES, COMPATIBLE, ...twins];
		const shown = (service: string, base_url: string | null = null) =>
			keyProvider({ ...KEYS[0], service, base_url }, services);
		expect([
			shown("openai-compatible", "https://api.moonshot.ai/v1"),
			shown("openai-compatible", "https://llm.example.com:8443"),
			shown("openai"),
			shown("mail-b"),
			shown("slack"),
		]).toEqual(["api.moonshot.ai", "llm.example.com:8443", "OpenAI", "메일 (mail-b)", "slack"]);
	});

	it("API 주소를 받는 서비스는 주소를 정리해 보내고 비었거나 쓸 수 없는 주소는 거절한다", () => {
		const service = "openai-compatible";
		const input = { service, name: "Kimi", secret: "sk-1", baseUrl: " https://api.moonshot.ai/v1/ " };
		const data = { name: "Kimi", base_url: "https://api.moonshot.ai/v1" };
		expect([validateKeyForm("create", input), validateKeyForm("edit", input)]).toStrictEqual([
			{ ok: true, mode: "create", data: { ...data, secret: "sk-1" } },
			{ ok: true, mode: "edit", data: { service, ...data, secret: "sk-1" } },
		]);
		expect(
			["  ", "http://api.moonshot.ai", "https://127.0.0.1/v1"].map((baseUrl) => [
				validateKeyForm("edit", { ...input, baseUrl }),
				validateKeyCheck(true, { ...input, baseUrl }),
			]),
		).toEqual(
			(["required", "invalid", "invalid"] as const).map((baseUrl) => [
				{ ok: false, errors: { baseUrl } },
				{ ok: false, errors: { baseUrl } },
			]),
		);
	});

	it("저장 전 연결 확인은 새 키면 비밀 키를 요구하고 저장된 키면 생략할 수 있다", () => {
		expect([
			validateKeyCheck(false, { service: "openai", secret: " " }),
			validateKeyCheck(false, { service: "openai", secret: " sk-1 " }),
			validateKeyCheck(true, { service: "openai", storedService: "openai", secret: " " }),
		]).toStrictEqual([
			{ ok: false, errors: { secret: true } },
			{ ok: true, data: { secret: "sk-1" } },
			{ ok: true, data: {} },
		]);
	});

	it("저장된 키의 공급자를 바꾸려면 비밀 키도 있어야 하고, 바꾼 공급자를 수정 요청에 싣는다", () => {
		const moved = { name: "Kimi", service: "openai-compatible", storedService: "openai", storedBaseUrl: null };
		const official = { ...moved, service: "google", secret: " " };
		const refused = { ok: false, errors: { secret: "moved" } };
		expect([validateKeyCheck(true, official), validateKeyForm("edit", official)]).toStrictEqual([refused, refused]);
		const empty = { ...moved, baseUrl: "", secret: "" };
		expect(validateKeyForm("edit", empty)).toStrictEqual({
			ok: false,
			errors: { baseUrl: "required", secret: "moved" },
		});
		const base_url = "https://api.moonshot.ai/v1";
		const typed = { ...moved, baseUrl: base_url, secret: "sk-2" };
		expect([validateKeyCheck(true, typed), validateKeyForm("edit", typed)]).toStrictEqual([
			{ ok: true, data: { secret: "sk-2", base_url } },
			{ ok: true, mode: "edit", data: { service: "openai-compatible", name: "Kimi", secret: "sk-2", base_url } },
		]);
	});

	it("저장된 키의 주소를 바꾸려면 비밀 키도 있어야 하고 주소가 그대로면 둘 다 보내지 않는다", () => {
		const service = "openai-compatible";
		const storedBaseUrl = "https://api.moonshot.ai/v1";
		const stored = { service, storedService: service, name: "Kimi", secret: " ", storedBaseUrl };
		const same = { ...stored, baseUrl: " https://api.moonshot.ai/v1/ " };
		const moved = { ...stored, baseUrl: "https://api.moonshot.cn/v1" };
		const base_url = moved.baseUrl;
		expect([validateKeyCheck(true, same), validateKeyForm("edit", same)]).toStrictEqual([
			{ ok: true, data: {} },
			{ ok: true, mode: "edit", data: { name: "Kimi" } },
		]);
		// 저장된 주소가 없던 키에 주소를 처음 적는 것도 바꾸는 것이다.
		for (const input of [moved, { ...moved, storedBaseUrl: null }]) {
			const refused = { ok: false, errors: { secret: "moved" } };
			expect([validateKeyCheck(true, input), validateKeyForm("edit", input)]).toStrictEqual([refused, refused]);
		}
		const typed = { ...moved, secret: " sk-2 " };
		expect([validateKeyCheck(true, typed), validateKeyForm("edit", typed)]).toStrictEqual([
			{ ok: true, data: { secret: "sk-2", base_url } },
			{ ok: true, mode: "edit", data: { service, name: "Kimi", secret: "sk-2", base_url } },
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
		expect(validateKeyForm("create", { service: "openai", name: "", secret: "   " })).toEqual({
			ok: false,
			errors: { name: true, secret: true },
		});
		// ADM-TLS-31.2
		expect(validateKeyForm("create", { service: "openai", name: " 작업용 ", secret: " sk-1234 " })).toEqual({
			ok: true,
			mode: "create",
			data: { name: "작업용", secret: "sk-1234" },
		});
		const editWithoutSecret = validateKeyForm("edit", {
			service: "openai",
			storedService: "openai",
			name: " 바꾼 이름 ",
			secret: "   ",
		});
		// ADM-TLS-31.3
		expect(editWithoutSecret).toStrictEqual({ ok: true, mode: "edit", data: { name: "바꾼 이름" } });
		// ADM-TLS-31.4
		expect(
			validateKeyForm("edit", { service: "openai", storedService: "openai", name: " 바꾼 이름 ", secret: " sk-9999 " }),
		).toEqual({
			ok: true,
			mode: "edit",
			data: { service: "openai", name: "바꾼 이름", secret: "sk-9999" },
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
		expect(validateKeyForm("create", { service: "openai", name: "", secret: "s" })).toEqual({
			ok: false,
			errors: { name: true },
		});
		expect(validateKeyForm("create", { service: "openai", name: "n", secret: "" })).toEqual({
			ok: false,
			errors: { secret: true },
		});
		expect(validateKeyForm("edit", { service: "openai", storedService: "openai", name: "", secret: "" })).toEqual({
			ok: false,
			errors: { name: true },
		});
	});
});
