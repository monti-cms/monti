import { describe, expect, it } from "vitest";
import { computeRowOffsets, parseSourceAligned, TITLE_ALIGN_KEY } from "./row-align.ts";

describe("row-align", () => {
	it("저장된 행 맞춤 설정은 기본이 켜짐이고 false일 때만 꺼진다", () => {
		expect(parseSourceAligned(null)).toBe(true);
		expect(parseSourceAligned("true")).toBe(true);
		expect(parseSourceAligned("weird")).toBe(true);
		expect(parseSourceAligned("false")).toBe(false);
	});

	it("원문 제목이 더 길면 연결된 첫 번역 블록을 아래로 밀어 상단을 맞춘다", () => {
		const source = [
			{ key: TITLE_ALIGN_KEY, top: 0 },
			{ key: "s1", top: 322 },
			{ key: "s2", top: 410 },
		];
		const target = [
			{ key: TITLE_ALIGN_KEY, top: 0 },
			{ key: "t1", top: 205 },
			{ key: "t2", top: 293 },
		];
		const links = new Map([
			[TITLE_ALIGN_KEY, TITLE_ALIGN_KEY],
			["s1", "t1"],
			["s2", "t2"],
		]);
		const result = computeRowOffsets(source, target, links);
		expect(result.source.size).toBe(0);
		expect([...result.target.entries()]).toEqual([["t1", 117]]);
	});

	it("원문에만 있는 미확인·제외 블록은 건너뛰고 다음 연결 쌍을 맞춘다", () => {
		const source = [
			{ key: "s1", top: 0 },
			{ key: "s2-unseen", top: 72 },
			{ key: "s3", top: 164 },
		];
		const target = [
			{ key: "t1", top: 0 },
			{ key: "t2", top: 76 },
		];
		const links = new Map([
			["s1", "t1"],
			["s3", "t2"],
		]);
		const result = computeRowOffsets(source, target, links);
		expect(result.source.size).toBe(0);
		expect([...result.target.entries()]).toEqual([["t2", 88]]);
	});

	it("번역에만 있는 추가 문단은 왼쪽 원문 다음 연결 블록을 밀어 맞춘다", () => {
		const source = [
			{ key: "s1", top: 0 },
			{ key: "s2", top: 72 },
		];
		const target = [
			{ key: "t1", top: 0 },
			{ key: "t2-extra", top: 76 },
			{ key: "t3", top: 182 },
		];
		const links = new Map([
			["s1", "t1"],
			["s2", "t3"],
		]);
		const result = computeRowOffsets(source, target, links);
		expect([...result.source.entries()]).toEqual([["s2", 110]]);
		expect(result.target.size).toBe(0);
	});

	it("번역에서 순서가 뒤집힌 블록은 겹치지 않게 건너뛰고 다음 순서 맞는 쌍부터 맞춘다", () => {
		const source = [
			{ key: "s1", top: 0 },
			{ key: "s2", top: 80 },
			{ key: "s3", top: 160 },
			{ key: "s4", top: 240 },
		];
		const target = [
			{ key: "t1", top: 0 },
			{ key: "t3", top: 80 },
			{ key: "t2", top: 180 },
			{ key: "t4", top: 260 },
		];
		const links = new Map([
			["s1", "t1"],
			["s2", "t2"],
			["s3", "t3"],
			["s4", "t4"],
		]);
		const result = computeRowOffsets(source, target, links);
		// s2->t2(index 2)를 맞추며 s4가 340으로 내려가고, s3->t3(index 1 <= 2)는 건너뛴 뒤 s4->t4(260->340)를 맞춘다.
		expect([...result.source.entries()]).toEqual([["s2", 100]]);
		expect([...result.target.entries()]).toEqual([["t4", 80]]);
	});

	it("1px 미만 차이나 뒤쪽 미연결 블록은 여백을 더하지 않는다", () => {
		const source = [
			{ key: "s1", top: 0 },
			{ key: "s2", top: 80.4 },
			{ key: "s3-tail", top: 160 },
		];
		const target = [
			{ key: "t1", top: 0 },
			{ key: "t2", top: 80 },
		];
		const links = new Map([
			["s1", "t1"],
			["s2", "t2"],
		]);
		const result = computeRowOffsets(source, target, links);
		expect(result.source.size).toBe(0);
		expect(result.target.size).toBe(0);
	});
});
