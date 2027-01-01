import type { Block, Collection, Doc, Entry, Jsonified, MediaItem } from "../../../data/types.ts";

// 화면 확장 플러그인이 받는 순수 데이터: 지금 화면의 맥락, 글쓰기 진단이 받는 초안, 진단 결과, 플러그인 API 계약.

/** 상태 줄 플러그인이 받는 지금 화면의 맥락. */
export interface AdminPluginContext {
	screen: "list" | "editor" | "media" | "other";
	/** 관리자 표시 언어. 상태 줄 항목 라벨을 언어에 맞게 바꿀 때 쓴다. */
	language?: "ko" | "en";
	collection?: string;
	/** 편집 화면에 열린 컬렉션의 스키마. */
	collectionSchema?: Collection;
	/** 편집 화면에 열린 글의 id. 아직 저장하지 않은 새 글은 `"new"`다. */
	entryId?: string;
	/**
	 * 편집 화면에서 글 하나를 연 동안의 이름. 새 글이 첫 저장으로 글이 되어도 그대로이고, 다른 글이나 다른 새 글을 열면 바뀌며 다시 쓰이지 않는다.
	 */
	editorSessionId?: string;
	locale?: string;
	/** 편집 화면에 열린 글의 마지막 서버 상태(발행 상태 · `updated_at` · `published_at`). */
	entry?: Entry;
	/** 편집 화면에 열린 글에 저장하지 않은 변경이 있는지. */
	isDirty?: boolean;
	/** 편집 화면에서 글을 연 동안의 지금 초안(저장 전 값 포함). */
	draft?: { slug: string | null; fields: Record<string, unknown>; body?: Doc };
}

/** 편집 중이던 새 글이 첫 저장으로 글이 되었다(`onEntryCreated`). */
export interface AdminEntryCreatedEvent {
	collection: string;
	entryId: string;
	/** 새 글을 쓰던 편집 화면의 `AdminPluginContext.editorSessionId`. */
	editorSessionId: string;
}

/** 글 하나를 연 편집 화면이 끝났다(`onEditorSessionEnd`). */
export interface AdminEditorSessionEndEvent {
	/** 끝난 편집 화면의 `AdminPluginContext.editorSessionId`. */
	editorSessionId: string;
}

/** 본문에 블록을 넣을 때 넘기는 선택 옵션. */
export interface PluginInsertOptions {
	/** 넣으려던 편집 화면의 `AdminPluginContext.editorSessionId`. 그사이 다른 글을 열었으면 넣지 않고 `false`를 돌려준다. */
	editorSessionId?: string;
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

/** 플러그인이 파일을 올릴 때 넘기는 선택 옵션. */
export interface PluginUploadOptions {
	/** 파일을 둘 미디어 폴더의 id. 생략하거나 `null`이면 최상위다. */
	folderId?: string | null;
	/** 보낸 만큼의 퍼센트(`0..100` 정수)를 받는다. */
	onProgress?: (percent: number) => void;
	/** 끊으면 기다리지 않고 `signal.reason`으로 거절한다. */
	signal?: AbortSignal;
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

/** 편집 중인 글을 서버에서 바꾸는 쓰기. 앞선 저장이 끝난 뒤의 `updated_at`을 받아 바뀐 글을 돌려준다. */
export type PluginEntryWrite = (expectedUpdatedAt: string) => Promise<Entry>;

/** 플러그인 팝업·페이지·`useBadge` 훅에 전달하는 데이터 · 이동 API. */
export interface AdminPluginApi {
	/** 관리자 표시 언어. */
	language: "ko" | "en";
	resource<T extends object = Record<string, (input?: unknown) => Promise<unknown>>>(name: string): PluginResource<T>;
	invalidate(...scopes: readonly PluginInvalidateScope[]): Promise<void>;
	/**
	 * 파일 하나를 올려 미디어에 등록하고 그 파일을 돌려준다. 취소하면 `signal.reason`을 그대로, 그 밖에는 `AdminClientError`를 던진다. 취소할
	 * 때 이미 나간 등록 요청은 서버에서 마저 끝날 수 있고, 그 파일도 미디어 화면에 나타난다.
	 */
	uploadMedia(file: File, options?: PluginUploadOptions): Promise<MediaItem>;
	/**
	 * 편집 중인 글을 `write`가 돌려준 글로 통째로 바꾸고 초안 편집으로 돌아간다. `write`는 편집 세션의 쓰기 줄에 서서 앞선
	 * 저장 뒤에 실행된다. 실패하거나 다른 글 · 다른 언어를 돌려주면 편집기를 그대로 두고 거절한다.
	 */
	replaceEntry(write: PluginEntryWrite): Promise<Entry>;
	/**
	 * 편집 중인 초안 본문의 현재 커서 자리에 블록들을 단일 되돌리기 단위로 넣는다. 편집 화면이 아니거나 읽기 전용이거나
	 * 넣을 블록이 비어 있으면 `false`를 돌려준다. 서버 답을 기다린 뒤에 넣는다면 기다리기 전의 `editorSessionId`를 함께 넘겨, 그사이 연
	 * 다른 글에 들어가지 않게 한다.
	 */
	insertBodyBlocks(blocks: readonly Block[], options?: PluginInsertOptions): boolean;
	/**
	 * 지정한 상태 줄 팝업(`"<플러그인 이름>:<항목 id>"`)을 연다. 이미 열려 있으면 그대로 두고, 화면 전환 직후라 아직 항목이
	 * 나타나기 전이면 대상 화면에 항목이 서는 순간 연다.
	 */
	openStatusBar(key: string): void;
	/**
	 * 관리자 안의 자리(`"/tools/keys"`, `"/c/posts/1?locale=ko"`)를 `<a href>`에 적을 주소로 바꾼다. 관리자가 놓인 경로를 앞에 붙인다.
	 * 다른 사이트나 `#`, `..`처럼 안전하지 않은 값이면 관리자의 첫 화면 주소다.
	 */
	href(to: string): string;
	/** 관리자 안의 자리로 옮긴다. 안전하지 않은 값이면 아무것도 하지 않는다. */
	navigate(to: string, options?: { replace?: boolean }): void;
}

/** 상태 줄 단추 항목에서 순수 계산이 읽는 부분. 아이콘·배지 훅·팝업은 화면 쪽(`../plugin.ts`)이 더한다. */
export interface StatusBarItemSpec {
	id: string;
	label: string | ((context: AdminPluginContext) => string);
	when?: (context: AdminPluginContext) => boolean;
}

/** 편집기 전체 화면 모드에서 순수 계산이 읽는 부분. */
export interface EditorViewSpec extends StatusBarItemSpec {
	/** `발행 및 글 작업` 메뉴나 우상단 막대 단추에 적는 이름. 없으면 `label`을 쓴다. */
	menuLabel?: string;
	/** 여는 단추가 서는 곳: 하단 상태 줄과 `발행 및 글 작업` 메뉴(`"statusBar"`, 기본), 또는 초안 편집기의 우상단 막대(`"topbar"`). */
	placement?: "statusBar" | "topbar";
}

/** 사이드바 플러그인 페이지에서 순수 계산이 읽는 부분. */
export interface PluginPageSpec {
	id: string;
	label: string | ((language: "ko" | "en") => string);
}

/** 미디어 `쓰는 곳`의 플러그인 출처에서 순수 계산이 읽는 부분. */
export interface MediaUseSpec {
	kind: string;
}

/** 편집기 `/` 슬래시 메뉴 플러그인 항목에서 순수 계산이 읽는 부분. */
export interface EditorSlashItemSpec {
	id: string;
	label: string | ((language: "ko" | "en") => string);
	/** 슬래시 메뉴에서 찾을 낱말들(공백 구분). */
	keywords?: string;
	when?: (context: AdminPluginContext) => boolean;
}

/** 순수 계산이 읽는 플러그인의 부분. */
export interface PluginSpec<
	I extends StatusBarItemSpec = StatusBarItemSpec,
	P extends PluginPageSpec = PluginPageSpec,
	T extends PluginPageSpec = PluginPageSpec,
	S extends PluginPageSpec = PluginPageSpec,
	V extends EditorViewSpec = EditorViewSpec,
	U extends MediaUseSpec = MediaUseSpec,
	E extends EditorSlashItemSpec = EditorSlashItemSpec,
> {
	name: string;
	statusBar?: readonly I[];
	pages?: readonly P[];
	toolsTabs?: readonly T[];
	settingsTabs?: readonly S[];
	editorViews?: readonly V[];
	mediaUses?: readonly U[];
	editorSlash?: readonly E[];
	diagnoseEntry?: (context: AdminDiagnoseContext) => readonly AdminDiagnostic[];
	/**
	 * 편집 중이던 새 글이 서버에 만들어진 직후 한 번 부른다. 저장하는 사이 편집 화면을 떠났어도 글이 만들어졌으면 부른다. 복제하거나
	 * 관계 칸에서 만든 글에는 부르지 않는다. 오류를 내도 저장과 다른 플러그인에 번지지 않는다.
	 */
	onEntryCreated?: (api: AdminPluginApi, event: AdminEntryCreatedEvent) => void;
	/**
	 * 편집 화면을 떠나고 그 화면이 보내던 저장까지 모두 끝나면 한 번 부른다. 이 뒤로 그 `editorSessionId`의 `onEntryCreated`는 오지 않으므로,
	 * 그 이름으로 담아 둔 것을 버려도 된다. 오류를 내도 다른 플러그인에 번지지 않는다.
	 */
	onEditorSessionEnd?: (api: AdminPluginApi, event: AdminEditorSessionEndEvent) => void;
}
