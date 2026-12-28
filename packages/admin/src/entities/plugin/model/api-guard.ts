import { isSafeInnerPath } from "../../../shared/lib/inner-path.ts";
import type { PluginInvalidateScope } from "./types.ts";

// 플러그인 API 공개 경계의 순수 검증 규칙: 인증 리소스 차단, 식별자 형식 검사, 예약 속성 차단, 캐시 무효화 범위 정규화, 이동할 자리 검사.

const FORBIDDEN_RESOURCES = new Set(["session", "admin"]);

const RESERVED_PROPS = new Set([
	"then",
	"catch",
	"finally",
	"toJSON",
	"toString",
	"valueOf",
	"constructor",
	"__proto__",
	"prototype",
]);

const VALID_IDENTIFIER = /^[a-zA-Z][a-zA-Z0-9_-]*$/;

/** 플러그인 리소스 Proxy에서 서버 호출로 이어지지 않아야 하는 Promise·객체 기본·심볼 속성인지. */
export function isReservedPluginProp(prop: string | symbol): prop is symbol | string {
	return typeof prop === "symbol" || RESERVED_PROPS.has(prop);
}

/** `api.resource(name)`의 리소스 이름 판정. 인증 리소스는 `"forbidden"`, 형식 위반은 `"invalid"`다. */
export function checkPluginResourceName(name: string): "ok" | "forbidden" | "invalid" {
	if (FORBIDDEN_RESOURCES.has(name)) return "forbidden";
	if (RESERVED_PROPS.has(name) || !VALID_IDENTIFIER.test(name)) return "invalid";
	return "ok";
}

/** 리소스 Proxy의 액션 이름이 유효한지 검사한다. */
export function isValidPluginActionName(name: string): boolean {
	return !RESERVED_PROPS.has(name) && VALID_IDENTIFIER.test(name);
}

/**
 * `api.invalidate` 범위를 새 쿼리 키 배열로 정규화한다. `"session"`과 빈 범위(`""`, `[]`)는 `null`로 무시한다.
 * 배열 첫 요소를 한 번만 읽어 새 배열로 복사하므로 getter/Proxy로 검사 시점과 매칭 시점의 값을 바꿀 수 없다.
 */
export function invalidateKeyOf(scope: PluginInvalidateScope): readonly unknown[] | null {
	if (typeof scope === "string") {
		if (scope === "" || scope === "session") return null;
		return [scope];
	}
	if (!Array.isArray(scope)) return null;
	const head: unknown = scope[0];
	if (typeof head !== "string" || head === "" || head === "session") return null;
	return [head, ...scope.slice(1)];
}

/** `api.href` · `api.navigate`가 받을 수 있는 관리자 안의 자리인지. */
export function isPluginDestination(to: string): boolean {
	return isSafeInnerPath(to) && !to.includes("#");
}
