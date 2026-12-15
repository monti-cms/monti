import { describe, expect, it } from "vitest";
import { computeDropTarget } from "./drop-target.ts";
import { normalizeLinkInput } from "./link-input.ts";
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
});
