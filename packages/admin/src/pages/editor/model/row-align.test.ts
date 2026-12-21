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
		expect([...result.target.entries()]).toEqual([["t1", 118]]);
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

	it("첫 블록 하나만 맨 뒤로 옮겨도 그 하나만 건너뛰고 나머지 블록 전체를 맞춘다", () => {
		const source = Array.from({ length: 5 }, (_, i) => ({ key: `s${i + 1}`, top: i * 100 }));
		// t1만 맨 뒤로 이동하고 t2..t5는 순서 유지
		const target = [
			{ key: "t2", top: 0 },
			{ key: "t3", top: 80 },
			{ key: "t4", top: 160 },
			{ key: "t5", top: 240 },
			{ key: "t1", top: 320 },
		];
		const links = new Map(Array.from({ length: 5 }, (_, i) => [`s${i + 1}`, `t${i + 1}`]));
		const result = computeRowOffsets(source, target, links);
		// s1->t1은 건너뛰고 s2->t2(0->100), s3->t3(80+100->200), s4->t4(160+120->300), s5->t5(240+140->400)가 모두 맞는다.
		expect(result.source.size).toBe(0);
		expect([...result.target.entries()]).toEqual([
			["t2", 100],
			["t3", 20],
			["t4", 20],
			["t5", 20],
		]);
	});

	it("홀수 픽셀 차이가 반복돼도 2px 반올림 오차가 누적되지 않는다", () => {
		const source = [
			{ key: "s1", top: 0 },
			{ key: "s2", top: 103 },
			{ key: "s3", top: 206 },
			{ key: "s4", top: 309 },
		];
		const target = [
			{ key: "t1", top: 0 },
			{ key: "t2", top: 100 },
			{ key: "t3", top: 200 },
			{ key: "t4", top: 300 },
		];
		const links = new Map([
			["s1", "t1"],
			["s2", "t2"],
			["s3", "t3"],
			["s4", "t4"],
		]);
		const result = computeRowOffsets(source, target, links);
		// s2: +4(104 vs 103), s3: 206-204=+2(206 vs 206), s4: 309-306=+4(310 vs 309) -> 누적 오차 <= 1px
		expect([...result.target.entries()]).toEqual([
			["t2", 4],
			["t3", 2],
			["t4", 4],
		]);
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
