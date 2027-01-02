import { describe, expect, it, vi } from "vitest";
import { elapsed, fileSize, localeName, MINUTE, shortDate } from "./format.ts";

const HOUR = 60 * MINUTE;

describe("값을 화면의 말로", () => {
	it("날짜는 달과 날을 두 자리로 적고 끝의 점을 뺀다", () => {
		vi.useFakeTimers();
		try {
			vi.setSystemTime(new Date(2027, 0, 1));
			const date = new Date(2027, 0, 5);
			expect([shortDate(date, "ko"), shortDate(date, "en"), shortDate(date.toISOString(), "ko")]).toEqual([
				"01. 05",
				"01/05",
				"01. 05",
			]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("파일 크기는 1024마다 단위를 올리고, 기가바이트에서 멈추며, 소수는 한 자리까지 적는다", () => {
		const sizes = [1023, 1024, 1536, 2.34 * 1024 ** 2, 1024 ** 3, 2048 * 1024 ** 3];
		expect(sizes.map((bytes) => fileSize(bytes, "en"))).toEqual([
			"1,023 byte",
			"1 kB",
			"1.5 kB",
			"2.3 MB",
			"1 GB",
			"2,048 GB",
		]);
	});

	it("지난 시간은 가장 큰 단위 하나로 내림하고, 하루 전도 `어제`가 아니라 수로 적는다", () => {
		const spans = [MINUTE, HOUR - 1, HOUR, 24 * HOUR - 1, 24 * HOUR, 49 * HOUR];
		expect(spans.map((ms) => elapsed(ms, "ko"))).toEqual([
			"1분 전",
			"59분 전",
			"1시간 전",
			"23시간 전",
			"1일 전",
			"2일 전",
		]);
	});

	it("언어 이름은 첫 글자를 대문자로 적고, 브라우저가 모르는 코드면 설정에 적힌 이름을 쓴다", () => {
		expect([localeName("fr", "fr"), localeName("not a code", "내 언어")]).toEqual(["Français", "내 언어"]);
	});
});
