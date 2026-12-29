import { MAX_VALUE_DEPTH } from "./constants.ts";
import { InputError } from "./input-error.ts";

export type Value = Record<string, unknown>;

/** 일반 객체(배열 · `null` 제외)인지. */
export function isRecord(value: unknown): value is Value {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 이름이나 키로 쓸 수 있는 문자열인지 확인한다. */
export function assertSafeKey(key: string): void {
	if (key === "__proto__") throw new InputError('"__proto__" 키는 쓸 수 없다');
	assertNoNul(key);
}

export function assertNoNul(text: string): void {
	if (text.includes("\u0000")) throw new InputError("NUL 문자는 쓸 수 없다");
}

/** 겹친 객체나 배열이 한도를 넘지 않는지 확인한다. */
export function assertValueDepth(objects: number, arrays: number): void {
	if (Math.max(objects, arrays) > MAX_VALUE_DEPTH) {
		throw new InputError(`값은 ${MAX_VALUE_DEPTH}단계보다 깊이 중첩할 수 없다`);
	}
}

/**
 * JSON 값에 NUL 문자, 자체 `__proto__` 키, 64단계를 넘는 중첩이 없는지 확인한다. `@monti-cms/transfer`와 같이 객체와 배열의
 * 단계를 따로 센다.
 */
export function assertSafeValue(value: unknown, objects = 0, arrays = 0): void {
	if (typeof value === "string") assertNoNul(value);
	if (typeof value !== "object" || value === null) return;
	const isArray = Array.isArray(value);
	const nextObjects = isArray ? objects : objects + 1;
	const nextArrays = isArray ? arrays + 1 : arrays;
	assertValueDepth(nextObjects, nextArrays);
	for (const [key, child] of Object.entries(value)) {
		if (!isArray) assertSafeKey(key);
		assertSafeValue(child, nextObjects, nextArrays);
	}
}
