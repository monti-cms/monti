import { describe, expect, it } from "vitest";
import { isSafeInnerPath } from "./inner-path.ts";

describe("isSafeInnerPath", () => {
	it("회귀: 브라우저가 끝의 공백을 떼면 다른 자리가 되는 경로는 거절하고, 뜻이 그대로인 공백은 받는다", () => {
		const trailing = [
			"/admin/.. ",
			"/.. ",
			"/sign-in ",
			"/%2e%2e ",
			"/..%20",
			"/sign-in%20",
			"/.. ?a=1",
			"/c/posts?q=a ",
			"/a\t",
		];
		expect(trailing.filter(isSafeInnerPath)).toEqual([]);
		const kept = ["/c/봄 신상", "/c/a%20b/1", "/c/posts?q=a b", "/c/posts?q=a%20"];
		expect(kept.filter((path) => !isSafeInnerPath(path))).toEqual([]);
	});
});
