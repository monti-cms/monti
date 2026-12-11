import type { ErrorCode, Monti } from "@monti-cms/core";

/**
 * 관리자가 쓰는 core의 모양(plan §3.4): `Monti`에서 리소스만 골라 낸다. 어댑터(`fixtureCore`, `httpCore`)는 이 모양 그대로다:
 * 같은 키 경로, 같은 시그니처. 화면은 이 타입만 본다.
 */
export type Core = Pick<
	Monti,
	| "entries"
	| "translationStatus"
	| "templates"
	| "folders"
	| "media"
	| "trash"
	| "schema"
	| "config"
	| "keys"
	| "session"
	| "admin"
>;

/** 리소스 이름. */
export type Resource = keyof Core;

/** 리소스 `R`의 작업 이름. */
export type Action<R extends Resource> = keyof Core[R] & string;

/** 작업의 결과: `Out<"entries", "list">` = `Awaited<ReturnType<Monti["entries"]["list"]>>`. */
export type Out<R extends Resource, A extends Action<R>> = Core[R][A] extends (...args: never[]) => Promise<infer O>
	? O
	: never;

/** 작업의 입력: `In<"entries", "list">` = `Parameters<Monti["entries"]["list"]>[0]`. 생략할 수 있는 입력은 `undefined`도 받는다. */
export type In<R extends Resource, A extends Action<R>> = Core[R][A] extends (input: infer I) => unknown ? I : never;

// 이름만 붙인다. 모양은 복사하지 않고 core에서 뽑는다.
export type Schema = Out<"schema", "get">;
export type Collection = Schema["collections"][string];
export type Entry = Out<"entries", "get">;
export type EntryList = Out<"entries", "list">;
export type EntryListInput = NonNullable<In<"entries", "list">>;
export type Folder = Out<"folders", "list">[number];
export type MediaItem = Out<"media", "list">["items"][number];
export type MediaDetail = Out<"media", "get">;
export type MediaListInput = NonNullable<In<"media", "list">>;
export type TrashItem = Out<"trash", "list">[number];
export type ApiKey = Out<"keys", "list">[number];
export type Template = Out<"templates", "get">;
export type TranslationStatus = Out<"translationStatus", "get">;
export type TranslationCount = Out<"translationStatus", "list">[number];
export type SessionState = Out<"session", "get">;
export type SiteConfig = Out<"config", "get">;

/**
 * 어댑터가 던지는 실패: core의 `MontiError`와 같은 `code`(`BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`).
 * core의 런타임(`MontiError` 클래스)은 서버 코드라 브라우저에 싣지 않고, 같은 모양을 여기서 만든다.
 */
export class CoreError extends Error {
	readonly code: ErrorCode;
	readonly details?: unknown;

	constructor(code: ErrorCode, message: string, details?: unknown) {
		super(message);
		this.name = "CoreError";
		this.code = code;
		this.details = details;
	}
}

/** `error`가 core의 실패 코드를 가졌으면 그 코드. 네트워크 실패처럼 코드가 없으면 undefined. */
export function errorCodeOf(error: unknown): ErrorCode | undefined {
	const code = (error as { code?: unknown } | null)?.code;
	const known: readonly string[] = ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "CONFLICT"];
	return typeof code === "string" && known.includes(code) ? (code as ErrorCode) : undefined;
}
