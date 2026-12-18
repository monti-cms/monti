import type { ComponentType } from "react";
import type { RenderComponentProps, RenderComponents } from "./types";

/** `core`의 `validate-doc.ts`와 동일한 최대 블록 중첩 단계. */
export const MAX_DEPTH = 32;

/** `http:`, `https:`, `mailto:` 스킴(대소문자 무관), `/` 하나로 시작하는 상대 경로, `#` 조각. */
const SAFE_URL = /^(?:https?:|mailto:|#|\/(?![/\\]))/i;

/** 코드 블록 언어 식별자에 허용할 문자 집합. 공백이나 슬래시 등 클래스 인젝션 문자를 차단한다. */
const SAFE_LANGUAGE = /^[a-zA-Z0-9_+#.-]+$/;

/** 제어 문자(U+0000~U+001F, U+007F)가 없는지 확인한다. */
function hasNoControlChar(value: string): boolean {
	for (const char of value) {
		if (char <= "\u001f" || char === "\u007f") return false;
	}
	return true;
}

/** 링크·미디어 주소로 안전한 URL인지 검사한다. */
export function isSafeUrl(value: unknown): value is string {
	return typeof value === "string" && SAFE_URL.test(value) && hasNoControlChar(value);
}

/** 코드 블록의 `attrs.language`에서 안전한 언어 이름을 추출한다. */
export function safeLanguage(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	const trimmed = value.trim();
	return SAFE_LANGUAGE.test(trimmed) ? trimmed : undefined;
}

/** 프로토타입 체인을 타지 않고 `components`에서 커스텀 컴포넌트를 안전하게 꺼낸다. */
export function componentOf(
	components: RenderComponents | undefined,
	key: string,
): ComponentType<RenderComponentProps> | undefined {
	if (components === undefined || !Object.hasOwn(components, key)) return undefined;
	return (components as Readonly<Record<string, ComponentType<RenderComponentProps> | undefined>>)[key];
}

/** 이미 사용된 ID 집합과 겹치지 않는 고유 ID를 배정하고 집합에 기록한다. */
export function uniqueId(base: string, used: Set<string>): string {
	let candidate = base;
	let suffix = 2;
	while (used.has(candidate)) {
		candidate = `${base}-${suffix}`;
		suffix++;
	}
	used.add(candidate);
	return candidate;
}

/** 일반 객체(배열·`null` 제외)인지 판별한다. */
export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 비어 있지 않은 문자열이면 그대로 돌려주고 아니면 `undefined`다. */
export function nonEmptyString(value: unknown): string | undefined {
	return typeof value === "string" && value !== "" ? value : undefined;
}

/** 유한한 숫자인지 판별한다. */
export function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

/** `min` 이상의 정수이면 그대로 돌려주고 아니면 `undefined`다. */
export function integerAtLeast(value: unknown, min: number): number | undefined {
	return Number.isInteger(value) && (value as number) >= min ? (value as number) : undefined;
}
