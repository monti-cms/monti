import { z } from "zod";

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

/** 제어 문자(ASCII 0x00~0x1F, 0x7F) 포함 여부. */
function hasControlChar(value: string): boolean {
	for (const char of value) {
		const code = char.charCodeAt(0);
		if (code <= 0x1f || code === 0x7f) return true;
	}
	return false;
}

/**
 * 로그인 후 복귀 주소 정규화.
 * `/` 하나로 시작하고 디코딩 가능한 문자열이며 제어 문자·경로 내 `\`·`.`/`..` 구간이 없고,
 * 디코딩한 첫 경로 구간이 대소문자 구분 없이 `sign-in`이 아닌 내부 경로만 허용한다.
 */
export function safeNextPath(next: string | undefined): string {
	if (!next?.startsWith("/") || next.startsWith("//")) return "/";
	let decoded: string;
	try {
		decoded = decodeURIComponent(next);
	} catch {
		return "/";
	}
	if (hasControlChar(decoded)) return "/";
	const rawPathname = next.split(/[?#]/, 1)[0];
	if (decodeURIComponent(rawPathname).includes("\\")) return "/";
	const segments = rawPathname.slice(1).split("/");
	if (
		segments.some((segment) => {
			const value = decodeURIComponent(segment);
			return value === "." || value === "..";
		})
	)
		return "/";
	const firstSegment = decodeURIComponent(segments[0]).toLowerCase();
	if (firstSegment === "sign-in") return "/";
	return next;
}
