import type { Doc, MontiEvent } from "@monti-cms/core";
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
