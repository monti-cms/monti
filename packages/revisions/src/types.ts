import type { Doc, DocIssue, Entry, ListResult, Monti, MontiEvent } from "@monti-cms/core";
import type { ColumnType, JSONColumnType } from "kysely";

/** `@monti-cms/revisions` 플러그인 옵션. */
export interface RevisionsPluginOptions {
	/** `(entry_id, locale)`당 최대 보관 이력 수(`1..2_147_483_647` 정수, 생략하면 무제한). */
	maxPerLocale?: number;
	/** `onEvent` 처리 중 오류가 났을 때 호출하는 콜백(생략하면 오류를 격리해 무시한다). */
	onError?: (error: unknown, event: MontiEvent) => void;
}

/** 밀리초 정밀도 시각 열: `Date`로 읽고, 넣을 때는 생략하면 DB 기본값이 들어간다. */
type TimestampColumn = ColumnType<Date, Date | string | undefined, Date | string>;

/** `revisions.revisions` 테이블의 행 구조. */
interface RevisionsTable {
	id: string;
	entry_id: string;
	collection: string;
	locale: string;
	version: number;
	slug: string;
	fields: JSONColumnType<Record<string, unknown>, string, string>;
	body: JSONColumnType<Doc | null, string | null, string | null>;
	published_at: ColumnType<Date, Date | string, Date | string>;
	created_at: TimestampColumn;
}

/** `revisions` 스키마의 Kysely 테이블 매핑. */
export type RevisionsDatabase = {
	"revisions.revisions": RevisionsTable;
};

/** `entries.publish` 이벤트 출력에서 이력 기록에 필요한 발행본 필드. */
export interface PublishedSnapshot {
	id: string;
	collection: string;
	locale: string;
	slug: string;
	fields: Record<string, unknown>;
	body?: Doc;
	published_at: Date;
}

/** `entries.removeLocale` 이벤트 출력 형태. */
export interface RemovedLocaleRef {
	id: string;
	locale: string;
}

/** 발행 이력 요약(`revisions.list` 항목). */
export interface RevisionSummary {
	id: string;
	entry_id: string;
	collection: string;
	locale: string;
	version: number;
	slug: string;
	/** 발행본의 `published_at` 시각. */
	published_at: Date;
	/** 이력이 기록된 시각(밀리초 정밀도). */
	created_at: Date;
}

/** 발행 이력 단건 상세(`revisions.get` 반환값). */
export interface Revision extends RevisionSummary {
	fields: Record<string, unknown>;
	/** 발행 당시 본문 스냅샷. 본문이 꺼진 컬렉션(`body`가 `null`)이면 키를 생략한다. */
	body?: Doc;
}

/** `revisions.list` 입력. */
export interface RevisionsListInput {
	entry_id: string;
	locale?: string;
	order?: "asc" | "desc";
	limit?: number;
	offset?: number;
}

/** `revisions.get` · `revisions.delete` 입력. */
export interface RevisionIdInput {
	id: string;
}

/** `revisions.restore` 입력. */
export interface RevisionRestoreInput {
	id: string;
	expected_updated_at?: string;
}

/** 복원 중 스키마 변경·비활성 참조·본문·슬러그 보정으로 발생한 경고. */
export type RestoreWarning =
	| { kind: "dropped_field"; path: string }
	| { kind: "incompatible_field"; path: string; reason: string }
	| { kind: "dropped_reference"; path: string; refId: string }
	| { kind: "dropped_body" }
	| { kind: "incompatible_body"; issues: DocIssue[] }
	| { kind: "body_unchanged" }
	| { kind: "slug_conflict"; requested: string; kept: string | null };

/** `revisions.restore` 반환값. */
export interface RestoreResult {
	entry: Entry;
	revision: RevisionSummary;
	warnings: RestoreWarning[];
}

/** `revisions()` 플러그인이 등록된 `monti`에서 `revisions` 작업을 호출하는 클라이언트. */
export interface RevisionsClient {
	list(input: RevisionsListInput): Promise<ListResult<RevisionSummary>>;
	get(input: RevisionIdInput): Promise<Revision>;
	delete(input: RevisionIdInput): Promise<void>;
	restore(input: RevisionRestoreInput): Promise<RestoreResult>;
}

/** `monti.transaction` 콜백이 받는 클라이언트 타입. */
export type TransactionClient = Parameters<Parameters<Monti["transaction"]>[0]>[0];

/** `monti.dryRun` 콜백이 받는 쓰기 전용 클라이언트 타입. */
export type DryRunClient = Parameters<Parameters<Monti["dryRun"]>[0]>[0];
