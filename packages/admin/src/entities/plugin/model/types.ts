import type { Collection, Doc, Jsonified } from "../../../data/types.ts";

// 화면 확장 플러그인이 받는 순수 데이터: 지금 화면의 맥락, 글쓰기 진단이 받는 초안, 진단 결과, 플러그인 API 계약.

/** 상태 줄 플러그인이 받는 지금 화면의 맥락. */
export interface AdminPluginContext {
	screen: "list" | "editor" | "media" | "other";
	collection?: string;
	entryId?: string;
	locale?: string;
	/** 편집 화면에서 글을 연 동안의 지금 초안(저장 전 값 포함). */
	draft?: { slug: string | null; fields: Record<string, unknown>; body?: Doc };
}

/** 글쓰기 진단(`diagnoseEntry`)이 받는 지금 초안. */
export interface AdminDiagnoseContext {
	collection: string;
	collectionSchema: Collection;
	entryId: string;
	locale: string;
	sourceLocale: string;
	slug: string | null;
	fields: Record<string, unknown>;
	body?: Doc;
}

/** 글쓰기 진단 하나. `target`이 있으면 `확인할 일`에서 눌러 그 필드나 블록으로 간다. */
export interface AdminDiagnostic {
	id: string;
	label: string;
	detail?: string;
	tone?: "neutral" | "warning";
	target?: { kind: "field" | "block"; id: string };
}

/** 플러그인이 서버 작업을 부를 때 넘기는 선택 옵션(`AdminCallOptions`와 같은 구조). */
export interface PluginCallOptions {
	signal?: AbortSignal;
	dryRun?: boolean;
}

/** 플러그인 API가 무효화할 수 있는 쿼리 범위: 리소스 이름 또는 리소스 이름으로 시작하는 쿼리 키 튜플. */
export type PluginInvalidateScope = string | readonly [string, ...unknown[]];

type PluginMethod<Fn> = Fn extends (...args: infer Args) => Promise<infer O>
	? Args extends []
		? (input?: undefined, options?: PluginCallOptions) => Promise<Jsonified<O>>
		: [] extends Args
			? (input?: Exclude<Args[0], undefined>, options?: PluginCallOptions) => Promise<Jsonified<O>>
			: (input: Args[0], options?: PluginCallOptions) => Promise<Jsonified<O>>
	: never;

/** 서버 리소스 타입 `T`의 작업을 HTTP JSON 응답(`Jsonified`)과 선택적 호출 옵션으로 감싼 프록시 타입. */
export type PluginResource<T extends object> = {
	[A in keyof T]: PluginMethod<T[A]>;
};

/** 플러그인 팝업·페이지·`useBadge` 훅에 전달하는 데이터 API. */
export interface AdminPluginApi {
	resource<T extends object = Record<string, (input?: unknown) => Promise<unknown>>>(name: string): PluginResource<T>;
	invalidate(...scopes: readonly PluginInvalidateScope[]): Promise<void>;
}

/** 상태 줄 단추 항목에서 순수 계산이 읽는 부분. 아이콘·배지 훅·팝업은 화면 쪽(`../plugin.ts`)이 더한다. */
export interface StatusBarItemSpec {
	id: string;
	label: string | ((context: AdminPluginContext) => string);
	when?: (context: AdminPluginContext) => boolean;
}

/** 사이드바 플러그인 페이지에서 순수 계산이 읽는 부분. */
export interface PluginPageSpec {
	id: string;
	label: string;
}

/** 순수 계산이 읽는 플러그인의 부분. */
export interface PluginSpec<
	I extends StatusBarItemSpec = StatusBarItemSpec,
	P extends PluginPageSpec = PluginPageSpec,
	T extends PluginPageSpec = PluginPageSpec,
	S extends PluginPageSpec = PluginPageSpec,
> {
	name: string;
	statusBar?: readonly I[];
	pages?: readonly P[];
	toolsTabs?: readonly T[];
	settingsTabs?: readonly S[];
	diagnoseEntry?: (context: AdminDiagnoseContext) => readonly AdminDiagnostic[];
}
