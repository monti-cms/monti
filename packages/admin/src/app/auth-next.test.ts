import { describe, expect, it } from "vitest";
import { signInNextOf } from "./auth-next.ts";

describe("signInNextOf", () => {
	it("ADM-APP-10 로그인 화면으로 보낼 복귀 경로를 정규화해 기본 경로나 안전하지 않은 경로·로그인 경로는 생략하고 나머지는 유지한다", () => {
		// ADM-APP-10.1
		expect(signInNextOf("/media?folder=f1")).toBe("/media?folder=f1");
		// ADM-APP-10.1
		expect(signInNextOf("/c/posts?q=../a")).toBe("/c/posts?q=../a");

		const omitted = ["/", "", "/sign-in", "/sign-in?next=/media", "/Sign-In/", "/c/../sign-in", "/c\\..\\sign-in"];
		for (const href of omitted) {
			// ADM-APP-10.2
			expect(signInNextOf(href)).toBeUndefined();
		}
	});
});
