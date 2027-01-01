import { afterEach, describe, expect, it, vi } from "vitest";
import { datetimeLocalToIso, isoToDatetimeLocal } from "../../../entities/field/model/datetime.ts";

afterEach(() => vi.restoreAllMocks());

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

	it("빈 값 · 글이 아닌 값 · 날짜가 아닌 글은 빈 칸으로 보이고, 없는 시각은 저장하지 않는다", () => {
		const values = ["", "  ", null, undefined, 0, new Date(0), "내일"];
		expect(values.map(isoToDatetimeLocal)).toEqual(values.map(() => ""));
		expect(["2026-99-14T10:00", "2026-12-14T99:00", " 2026-12-14T10:00"].map(datetimeLocalToIso)).toEqual([
			undefined,
			undefined,
			undefined,
		]);
	});

	it("회귀: 협정 세계시보다 늦은 시간대에서는 음수 오프셋을 붙이고 같은 순간을 가리킨다", () => {
		// 시험을 돌리는 기기의 시간대와 상관없이 5시간 30분 늦은 곳처럼 읽는다.
		const there = (date: Date) => new Date(date.getTime() - 330 * 60_000);
		vi.spyOn(Date.prototype, "getFullYear").mockImplementation(function (this: Date) {
			return there(this).getUTCFullYear();
		});
		vi.spyOn(Date.prototype, "getMonth").mockImplementation(function (this: Date) {
			return there(this).getUTCMonth();
		});
		vi.spyOn(Date.prototype, "getDate").mockImplementation(function (this: Date) {
			return there(this).getUTCDate();
		});
		vi.spyOn(Date.prototype, "getHours").mockImplementation(function (this: Date) {
			return there(this).getUTCHours();
		});
		vi.spyOn(Date.prototype, "getMinutes").mockImplementation(function (this: Date) {
			return there(this).getUTCMinutes();
		});
		const typed = "2026-12-14T10:00";
		const iso = datetimeLocalToIso(typed) ?? "";
		expect(iso).toMatch(/-05:30$/);
		expect(Date.parse(iso)).toBe(new Date(typed).getTime());
	});
});
