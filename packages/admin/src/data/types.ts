import type { Monti } from "@monti-cms/core";

export type { Block, Doc, ErrorCode, PublicationState } from "@monti-cms/core";

/**
 * 화면이 받는 값의 타입은 core에서만 뽑는다(plan §3.4): `Monti`에서 리소스만 골라 낸 모양. 복사한 타입은 없다:
 * core가 바뀌면 fixture와 화면 props가 컴파일 오류를 낸다.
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
export type Field = Collection["fields"][string];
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
