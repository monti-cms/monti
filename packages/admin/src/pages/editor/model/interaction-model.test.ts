import { describe, expect, it } from "vitest";
import { computeDropTarget } from "./drop-target.ts";
import { edgeScrollSpeed } from "./edge-scroll.ts";
import { normalizeLinkInput, pastedLink } from "./link-input.ts";
import { filterSlashItems, type SlashEntry } from "./slash-filter.ts";

const ITEMS: SlashEntry[] = [
	{ group: "basic", label: "문단", keywords: "paragraph text" },
	{ group: "basic", label: "제목 1", keywords: "h1 heading", hint: "#" },
	{ group: "basic", label: "제목 2", keywords: "h2 heading", hint: "##" },
	{ group: "basic", label: "할 일 목록", keywords: "todo checklist", hint: "[]" },
	{ group: "media", label: "이미지", keywords: "image photo" },
	{ group: "advanced", label: "코드 블록", keywords: "code", hint: "```" },
];
const found = (query: string) => filterSlashItems(ITEMS, query).map((item) => item.label);

describe("pages/editor 인터랙션 순수 모델", () => {
	it("ADM-INT-20 슬래시 항목 필터 함수가 묶음 순서와 띄어쓰기 없는 검색어·단축 표기로 항목을 걸러낸다", () => {
		// ADM-INT-20.1
		expect(filterSlashItems(ITEMS, "")).toEqual(ITEMS);
		// ADM-INT-20.2
		expect([found("제목2"), found("##"), found("코드블록"), found("[]")]).toEqual([
			["제목 2"],
			["제목 2"],
			["코드 블록"],
			["할 일 목록"],
		]);
	});

	it("ADM-INT-21 링크 주소 정규화 함수가 앞뒤 공백을 정리하고 도메인에 https를 보완한다", () => {
		const inputs = ["  example.dev/docs  ", "https://example.dev", "mailto:a@b.dev", "/about", "#top"];
		// ADM-INT-21.1
		expect(inputs.map(normalizeLinkInput)).toEqual([
			"https://example.dev/docs",
			"https://example.dev",
			"mailto:a@b.dev",
			"/about",
			"#top",
		]);
	});

	it("ADM-INT-22 드롭 위치 계산 함수가 포인터 y 좌표와 블록 상자 목록에서 놓일 블록과 앞뒤 방향을 계산한다", () => {
		const blocks = [
			{ top: 0, bottom: 40 },
			{ top: 50, bottom: 90 },
			{ top: 100, bottom: 140 },
		];
		const at = (y: number) => computeDropTarget(y, blocks, 2);
		// ADM-INT-22.1
		expect([at(60), at(85)]).toEqual([
			{ index: 1, place: "before" },
			{ index: 1, place: "after" },
		]);
		// ADM-INT-22.2
		expect(at(120)).toBeNull();
	});

	it("ADM-INT-23 링크 주소 정규화 함수가 위험 스킴, 제어 문자, 중간 공백, 점 없는 단어를 거절한다", () => {
		const inputs = [
			"javascript:alert(1)",
			"data:text/html,x",
			"//evil.dev",
			"/\\evil.dev",
			"/a\tb",
			"hello world",
			"guide",
			"",
		];
		// ADM-INT-23.1
		expect(inputs.map(normalizeLinkInput)).toEqual(inputs.map(() => null));
	});

	it("ADM-INT-25 가장자리 자동 스크롤 속도 함수가 위·아래 가장자리 거리와 이동 방향에 따라 속도를 계산한다", () => {
		const view = { top: 100, bottom: 500 };
		const speed = (pointerY: number, startY = 300) => edgeScrollSpeed(pointerY, view, startY);
		const [nearTop, top, nearBottom, bottom] = [speed(160), speed(110), speed(440), speed(490)];
		// ADM-INT-25.1
		expect([nearTop < 0, top < nearTop, nearBottom > 0, bottom > nearBottom]).toEqual([true, true, true, true]);
		// ADM-INT-25.2
		expect([speed(300, 200), speed(172), speed(428), speed(120, 110), speed(480, 490)]).toEqual([0, 0, 0, 0, 0]);
	});
});

describe("pages/editor 인터랙션 경계", () => {
	it("슬래시 검색은 영어 낱말을 대소문자 없이 앞에서부터 맞추고, 낱말 가운데는 맞추지 않는다", () => {
		expect([found("TEXT"), found("photo"), found("hoto"), found("]"), found("제목  2"), found("없는 말")]).toEqual([
			["문단"],
			["이미지"],
			[],
			[],
			["제목 2"],
			[],
		]);
	});

	it("포트 · 한글 도메인 · 붙임표가 있는 도메인은 링크로 완성하고, 끝 이름이 글자가 아니거나 붙임표로 끝나면 거절한다", () => {
		const domains = ["a.b.example.dev:8080/docs?q=1", "한글.kr", "my-site.dev", "x1.dev#top", "a1b.dev"];
		expect(domains.map(normalizeLinkInput)).toEqual(domains.map((domain) => `https://${domain}`));
		const broken = ["v1.2", "a-.dev", "a..dev", "example.dev:port", "example.dev:123456", "!.dev", "x.d"];
		expect(broken.map(normalizeLinkInput)).toEqual(broken.map(() => null));
	});

	it("붙여넣은 글은 http(s)로 시작하는 주소 하나일 때만 링크다", () => {
		expect(["  HTTPS://x.dev/a\n", "http://x.dev"].map(pastedLink)).toEqual(["HTTPS://x.dev/a", "http://x.dev"]);
		const texts = [
			"x.dev",
			"보기 https://x.dev",
			"x.dev/https://a.dev",
			"https://x.dev 보기",
			"mailto:a@b.dev",
			"/about",
		];
		expect(texts.map(pastedLink)).toEqual(texts.map(() => null));
	});

	it("겹친 블록에서는 가장 작은 블록을, 블록 사이에서는 가장 가까운 블록을 고르고, 블록이 없으면 놓을 곳이 없다", () => {
		const nested = [
			{ top: 0, bottom: 200 },
			{ top: 100, bottom: 140 },
		];
		expect(computeDropTarget(110, nested, 5)).toEqual({ index: 1, place: "before" });
		expect(computeDropTarget(110, nested.toReversed(), 5)).toEqual({ index: 0, place: "before" });
		expect(computeDropTarget(260, nested, 5)).toEqual({ index: 0, place: "after" });
		expect(computeDropTarget(10, [], 0)).toBeNull();
	});

	it("가장자리를 벗어나면 초속 900px로 흐르고, 낮은 화면에서는 가장자리가 화면의 1/4로 줄어 가운데가 남는다", () => {
		const tall = { top: 100, bottom: 500 };
		expect([edgeScrollSpeed(50, tall, 300), edgeScrollSpeed(536, tall, 300), edgeScrollSpeed(464, tall, 300)]).toEqual([
			-900, 900, 450,
		]);
		const low = { top: 100, bottom: 200 };
		expect([edgeScrollSpeed(130, low, 150), edgeScrollSpeed(170, low, 150), edgeScrollSpeed(200, low, 150)]).toEqual([
			0, 0, 900,
		]);
	});
});
