import { z } from "zod";
import { isSafeInnerPath } from "../../../shared/lib/inner-path.ts";

// 로그인 폼 검증과 복귀 주소 정규화의 순수 규칙. core `admin.create`와 같은 `z.email()`을 쓴다.

const emailSchema = z.email();

export type EmailFieldError = "required" | "invalidEmail";
export type PasswordFieldError = "required";

export type SignInValidation =
	| { ok: true; email: string; password: string }
	| { ok: false; emailError?: EmailFieldError; passwordError?: PasswordFieldError };

/** 이메일은 앞뒤 공백만 정리해 `z.email()`로 검사하고, 비밀번호는 공백도 그대로 유지해 빈 값만 거절한다. */
export function validateSignIn(email: string, password: string): SignInValidation {
	const trimmed = email.trim();
	const emailError: EmailFieldError | undefined =
		trimmed === "" ? "required" : emailSchema.safeParse(trimmed).success ? undefined : "invalidEmail";
	const passwordError: PasswordFieldError | undefined = password === "" ? "required" : undefined;
	if (emailError !== undefined || passwordError !== undefined) return { ok: false, emailError, passwordError };
	return { ok: true, email: trimmed, password };
}

/** 로그인 후 복귀 주소 정규화. 첫 경로 구간이 (풀어서, 대소문자 구분 없이) `sign-in`이 아닌 안전한 내부 경로만 허용한다. */
export function safeNextPath(next: string | undefined): string {
	if (next === undefined || !isSafeInnerPath(next)) return "/";
	const [firstSegment = ""] = next.slice(1).split(/[/?#]/, 1);
	return decodeURIComponent(firstSegment).toLowerCase() === "sign-in" ? "/" : next;
}
