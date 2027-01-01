import type { Doc, DocIssue, Entry, ListResult, Monti, MontiEvent } from "@monti-cms/core";
import type { ColumnType, JSONColumnType } from "kysely";

/** 조각의 정리 상태: 미정리(`"inbox"`) 또는 보관(`"archived"`). */
export type InboxStatus = "inbox" | "archived";

/** `@monti-cms/inbox` 플러그인 옵션. */
export interface InboxPluginOptions {
	/** `onEvent` 정리 중 오류가 났을 때 호출하는 콜백(생략하면 오류를 격리해 무시한다). */
	onError?: (error: unknown, event: MontiEvent) => void;
}

/** 조각에 담긴 링크와 그 미리보기 정보. */
export interface InboxLink {
	url: string;
	title: string | null;
	description: string | null;
	image: string | null;
	site_name: string | null;
}

/** 조각이 연결된 글 하나. */
export interface InboxEntryLink {
	collection: string;
	entry_id: string;
	/** 이 글에 썼다고 표시한 시각. 아직 쓰지 않았으면 `null`. 글마다 따로 남는다. */
	used_at: Date | null;
}

/** 조각에 저장할 글 연결 하나. */
export interface InboxEntryLinkInput {
	collection: string;
	entry_id: string;
	/** 이 글에 썼는지. 생략하면 저장된 표시를 그대로 둔다(새 연결이면 쓰지 않은 것이다). */
	used?: boolean;
}

/** 태그 하나와 그 태그를 쓰는 조각 수. */
export interface InboxTagCount {
	tag: string;
	count: number;
}

/** 목록과 다건 수정이 돌려주는 조각 요약: 본문 전체 대신 발췌와 대표 이미지만 담는다. */
export interface InboxItemSummary {
	id: string;
	title: string | null;
	link: InboxLink | null;
	/** 본문(`body`) 텍스트 앞부분 발췌(최대 200자). 본문에 적힌 `link.url`은 뺀다. 남는 텍스트가 없으면 `null`. */
	excerpt: string | null;
	/** 본문(`body`) 블록 트리에서 `attrs.mediaId`를 가진 첫 `image` 블록의 미디어 ID. 없으면 `null`. */
	preview_media_id: string | null;
	has_body: boolean;
	tags: string[];
	status: InboxStatus;
	/** 인박스 맨 위에 고정한 시각. 고정하지 않았으면 `null`. 보관한 조각은 늘 `null`이다. */
	pinned_at: Date | null;
	entries: InboxEntryLink[];
	created_at: Date;
	updated_at: Date;
}

/** 조각 단건 상세. */
export interface InboxItem extends InboxItemSummary {
	/** 리치 텍스트 본문. 본문이 없으면 키를 생략한다. */
	body?: Doc;
}

/** `inbox.list` 입력. */
export interface InboxListInput {
	status?: InboxStatus;
	tag?: string;
	/** 여러 태그 가운데 하나라도 일치하는 조각을 조회한다. */
	tags?: string[];
	search?: string;
	has_link?: boolean;
	has_media?: boolean;
	/** 특정 글에 연결된 조각만 조회할 때 `entry_id`와 함께 지정한다. */
	collection?: string;
	entry_id?: string;
	sort?: "created_at" | "updated_at";
	order?: "asc" | "desc";
	limit?: number;
	offset?: number;
}

/** `inbox.tags` 입력. */
export interface InboxTagsInput {
	status?: InboxStatus;
}

/** `inbox.create` 입력. `title`·`link`·`body` 중 하나 이상은 값이 있어야 한다. */
export interface InboxCreateInput {
	title?: string | null;
	link?: {
		url: string;
		title?: string | null;
		description?: string | null;
		image?: string | null;
		site_name?: string | null;
	} | null;
	body?: Doc | null;
	tags?: string[];
	status?: InboxStatus;
	/** 인박스 맨 위에 고정할지. 보관한 조각은 고정할 수 없고, 고정한 조각을 보관하면 고정이 풀린다. */
	pinned?: boolean;
	entries?: InboxEntryLinkInput[];
}

/** `inbox.update` 입력: 조각 하나(`id`)를 고치거나, 여러 조각(`ids`)의 상태를 한 번에 바꾼다. */
export type InboxUpdateInput =
	| (InboxCreateInput & { id: string; expected_updated_at?: string })
	| {
			/** 일괄 상태를 바꿀 조각 ID 목록(1~100개, 중복 제거). 하나라도 없으면 전체 거절한다. */
			ids: string[];
			status: InboxStatus;
	  };

/** `inbox.delete` 입력: 조각 하나(`id`) 또는 여러 조각(`ids`). */
export type InboxDeleteInput =
	| { id: string }
	| {
			/** 일괄 삭제할 조각 ID 목록(1~100개, 중복 제거). 하나라도 없으면 전체 거절한다. */
			ids: string[];
	  };

/** `inbox.promote` 입력. */
export interface InboxPromoteInput {
	/** 승격할 조각 ID 목록(1~50개, 중복 불가, 전달 순서대로 병합). */
	ids: string[];
	collection: string;
	locale: string;
	slug?: string | null;
	folder_id?: string | null;
	fields?: Record<string, unknown>;
	/** 직접 작성한 초안 본문. 생략하고 대상 컬렉션에 `body: true`면 선택 조각을 합쳐 만든다. */
	body?: Doc;
	/** 승격한 조각을 `"archived"`로 바꿀지 여부(기본 `true`). 본문이 호환되지 않아 건너뛴 조각은 자동 보관하지 않는다. */
	archive?: boolean;
}

/** 승격하면서 초안에 옮기지 못한 것: 본문 전체, 비활성 미디어 참조, 현재 규칙과 맞지 않는 조각 본문. */
export type PromoteWarning =
	| { kind: "dropped_body" }
	| { kind: "dropped_reference"; item_id: string; path: "body"; refId: string }
	| { kind: "incompatible_body"; item_id: string; issues: DocIssue[] };

/** `inbox.promote` 결과: 새 초안, 연결된 조각들(전달한 순서), 경고. */
export interface PromoteResult {
	entry: Entry;
	items: InboxItemSummary[];
	warnings: PromoteWarning[];
}

/** `inbox.fetchLink` 입력. */
export interface FetchLinkInput {
	url: string;
}

/** `inbox()` 플러그인이 등록된 `monti`에서 `inbox` 작업을 호출하는 클라이언트. */
export interface InboxClient {
	list(input?: InboxListInput): Promise<ListResult<InboxItemSummary>>;
	get(input: { id: string }): Promise<InboxItem>;
	tags(input?: InboxTagsInput): Promise<InboxTagCount[]>;
	create(input: InboxCreateInput): Promise<InboxItem>;
	update(input: Extract<InboxUpdateInput, { id: string }>): Promise<InboxItem>;
	update(input: Extract<InboxUpdateInput, { ids: string[] }>): Promise<InboxItemSummary[]>;
	update(input: InboxUpdateInput): Promise<InboxItem | InboxItemSummary[]>;
	delete(input: InboxDeleteInput): Promise<void>;
	promote(input: InboxPromoteInput): Promise<PromoteResult>;
	fetchLink(input: FetchLinkInput): Promise<InboxLink>;
}

/** `monti.transaction` 안에서 쓰는 `inbox` 클라이언트: 롤백할 수 없는 외부 효과(`fetchLink`)는 보이지 않는다. */
export type InboxTransactionClient = Omit<InboxClient, "fetchLink">;

/** `monti.dryRun` 안에서 쓰는 `inbox` 클라이언트: 쓰기만 보인다. */
export type InboxDryRunClient = Pick<InboxClient, "create" | "update" | "delete" | "promote">;

/** `monti.transaction` 콜백이 받는 클라이언트 타입. */
export type TransactionClient = Parameters<Parameters<Monti["transaction"]>[0]>[0];

/** `monti.dryRun` 콜백이 받는 쓰기 전용 클라이언트 타입. */
export type DryRunClient = Parameters<Parameters<Monti["dryRun"]>[0]>[0];

/** 밀리초 정밀도 시각 열: `Date`로 읽고, 넣을 때는 생략하면 DB 기본값이 들어간다. */
type TimestampColumn = ColumnType<Date, Date | undefined, Date>;

/** null을 허용하는 `text` 열: 넣을 때는 생략할 수 있다. */
type NullableText = ColumnType<string | null, string | null | undefined, string | null>;

/** `inbox.items` 테이블의 행 구조. */
interface ItemsTable {
	id: string;
	title: NullableText;
	link_url: NullableText;
	link_title: NullableText;
	link_description: NullableText;
	link_image: NullableText;
	link_site_name: NullableText;
	body: JSONColumnType<Doc | null, string | null | undefined, string | null>;
	tags: ColumnType<string[], string[] | undefined, string[]>;
	status: ColumnType<InboxStatus, InboxStatus | undefined, InboxStatus>;
	pinned_at: ColumnType<Date | null, Date | null | undefined, Date | null>;
	created_at: TimestampColumn;
	updated_at: TimestampColumn;
}

/** `inbox.item_entries` 테이블의 행 구조. */
interface ItemEntriesTable {
	item_id: string;
	collection: string;
	entry_id: string;
	used_at: ColumnType<Date | null, Date | null | undefined, Date | null>;
	created_at: TimestampColumn;
}

/** `inbox` 스키마의 Kysely 테이블 매핑. */
export type InboxDatabase = {
	"inbox.items": ItemsTable;
	"inbox.item_entries": ItemEntriesTable;
};

/** 쓰기가 저장할 조각 열. `undefined`인 열은 만들 때 DB 기본값을 쓰고, 고칠 때 그대로 둔다. */
export interface ItemColumns {
	title?: string | null;
	link_url?: string | null;
	link_title?: string | null;
	link_description?: string | null;
	link_image?: string | null;
	link_site_name?: string | null;
	body?: Doc | null;
	tags?: string[];
	status?: InboxStatus;
	pinned_at?: Date | null;
}

/** 글 연결까지 함께 읽은 조각 한 행. */
export interface StoredItem extends Required<ItemColumns> {
	id: string;
	entries: InboxEntryLink[];
	created_at: Date;
	updated_at: Date;
}

/** 기본값을 채운 `inbox.list` 조회 조건. */
export type ListQuery = InboxListInput & Required<Pick<InboxListInput, "sort" | "order" | "limit" | "offset">>;
