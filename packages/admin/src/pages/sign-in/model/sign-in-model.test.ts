import { describe, expect, it } from "vitest";
import { safeNextPath, validateSignIn } from "./sign-in-model.ts";

describe("sign-in-model", () => {
	it("ADM-SGN-9 이메일과 비밀번호 입력 검증이 공백 정리와 필수·형식 검사를 수행한다", () => {
		// ADM-SGN-9.1
		expect(validateSignIn("  Admin@Example.DEV  ", "  pw 123  ")).toEqual({
			ok: true,
			email: "Admin@Example.DEV",
			password: "  pw 123  ",
		});

		// ADM-SGN-9.2
		expect(validateSignIn("   ", "pw")).toEqual({ ok: false, emailError: "required", passwordError: undefined });
		// ADM-SGN-9.2
		expect(validateSignIn("not-an-email", "pw")).toEqual({
			ok: false,
			emailError: "invalidEmail",
			passwordError: undefined,
		});

		// ADM-SGN-9.3
		expect(validateSignIn("admin@example.dev", "")).toEqual({
			ok: false,
			emailError: undefined,
			passwordError: "required",
		});
		// ADM-SGN-9.3
		expect(validateSignIn("", "")).toEqual({ ok: false, emailError: "required", passwordError: "required" });
	});

	it("ADM-SGN-10 로그인 후 복귀 주소 정규화가 안전한 내부 경로만 허용하고 외부 주소나 루프 경로는 기본 경로로 바꾼다", () => {
		// ADM-SGN-10.1
		expect(safeNextPath("/c/posts?folder=1")).toBe("/c/posts?folder=1");
		// ADM-SGN-10.1
		expect(safeNextPath("/c/posts?q=../a")).toBe("/c/posts?q=../a");
		// ADM-SGN-10.1
		expect(safeNextPath("/trash")).toBe("/trash");
		// ADM-SGN-10.1
		expect(safeNextPath("/sign-in-help")).toBe("/sign-in-help");

		const rejected: (string | undefined)[] = [
			undefined,
			"",
			"https://evil.dev",
			"//evil.dev",
			"/\\evil.dev",
			"javascript:alert(1)",
			"/a\nb",
			"/a\x00b",
			"/a\x1fb",
			"/a\x7fb",
			"/a%0Ab",
			"/%E0%A4%A",
			"/sign-in",
			"/sign-in/",
			"/Sign-In",
			"/%73ign-in",
			"/sign-in#x",
			"/sign-in?next=/c/posts",
			"/./sign-in",
			"/c/../sign-in",
			"/%2e/sign-in",
			"/c\\..\\sign-in",
			"/c/%5c../sign-in",
		];
		for (const candidate of rejected) {
			// ADM-SGN-10.2
			expect(safeNextPath(candidate)).toBe("/");
		}
	});

	it("회귀: 끝에 공백을 붙여 로그인 화면이나 상위 경로를 가리키는 복귀 주소는 기본 경로로 바꾼다", () => {
		const padded = ["/sign-in ", "/sign-in%20", "/Sign-In ?next=/trash", "/.. ", "/admin/.. "];
		expect(padded.map(safeNextPath)).toEqual(padded.map(() => "/"));
	});
});
