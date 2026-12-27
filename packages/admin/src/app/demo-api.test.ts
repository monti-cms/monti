import { describe, expect, it } from "vitest";
import { demoApiOf } from "./demo-api.ts";

const ORIGIN = "http://localhost:5174";

describe("demoApiOf", () => {
	it("회귀: 같은 출처의 경로만 서버 주소로 받는다", () => {
		expect(demoApiOf("?api=/cms/api", ORIGIN)).toBe("/cms/api");
	});

	it("회귀: 다른 출처로 풀릴 수 있거나 모양이 틀린 값은 버려, 로그인 정보가 밖으로 나가지 않는다", () => {
		const values = [
			"",
			"cms/api",
			"https://evil.example/api",
			"//evil.example/api",
			"//localhost:5174/api",
			"/\\evil.example/api",
			"/\t/evil.example/api",
			" /api",
			"/a pi",
			"/api?x=1",
			"/api#x",
			"javascript:alert(1)",
		];
		const accepted = values.filter((value) => demoApiOf(`?api=${encodeURIComponent(value)}`, ORIGIN) !== undefined);
		expect(accepted).toEqual([]);
		expect(demoApiOf("", ORIGIN)).toBeUndefined();
	});
});
