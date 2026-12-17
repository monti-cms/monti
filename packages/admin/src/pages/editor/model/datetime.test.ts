import { describe, expect, it } from "vitest";
import { datetimeLocalToIso, isoToDatetimeLocal } from "./datetime.ts";

describe("날짜 칸 값 변환", () => {
	it("회귀: 연도를 다 치지 않은 값과 없는 날짜는 저장할 값으로 바꾸지 않는다", () => {
		const typing = [
			"0002-12-14T10:00",
			"0020-12-14T10:00",
			"0202-12-14T10:00",
			"20261-12-14T10:00",
			"2026-12",
			"",
			"글",
		];
		expect(typing.map(datetimeLocalToIso)).toEqual(typing.map(() => undefined));
	});

	it("회귀: 네 자리 연도는 오프셋이 붙은 값으로 바뀌고 다시 같은 값으로 보인다", () => {
		const values = ["1000-01-02T03:04", "2026-12-14T10:00", "9999-12-31T23:59"];
		const saved = values.map(datetimeLocalToIso);
		expect([
			saved.every((iso) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00[+-]\d{2}:\d{2}$/.test(iso ?? "")),
			saved.map(isoToDatetimeLocal),
		]).toEqual([true, values]);
	});

	it("회귀: 네 자리가 안 되는 연도가 저장돼 있어도 날짜 칸이 읽는 네 자리 연도로 보인다", () => {
		expect(isoToDatetimeLocal("0202-12-14T10:00:00Z")).toMatch(/^0202-12-1\dT\d{2}:\d{2}$/);
	});
});
