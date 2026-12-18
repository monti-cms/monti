import type { Migration, MigrationDb } from "@monti-cms/core";
import { type ColumnDefinitionBuilder, sql } from "kysely";

/** 밀리초 정밀도 시각 열의 타입. */
const MS_TIMESTAMP = sql`timestamptz(3)`;

/** 시각 열은 비울 수 없고, 생략하면 현재 시각을 밀리초로 잘라 기록한다. */
function stampedNow(column: ColumnDefinitionBuilder): ColumnDefinitionBuilder {
	return column.notNull().defaultTo(sql`date_trunc('milliseconds', now())`);
}

/** `revisions` 스키마에 발행 이력 테이블과 제약·색인을 만든다. `search_path`는 변경하지 않는다. */
async function createRevisionsSchema(db: MigrationDb): Promise<void> {
	await db.schema.createSchema("revisions").execute();
	await db.schema
		.withSchema("revisions")
		.createTable("revisions")
		.addColumn("id", "uuid", (column) => column.primaryKey())
		.addColumn("entry_id", "uuid", (column) => column.notNull())
		.addColumn("collection", "text", (column) => column.notNull())
		.addColumn("locale", "text", (column) => column.notNull())
		.addColumn("version", "integer", (column) => column.notNull().check(sql`version >= 1`))
		.addColumn("slug", "text", (column) => column.notNull())
		.addColumn("fields", "jsonb", (column) => column.notNull())
		.addColumn("body", "jsonb")
		.addColumn("published_at", MS_TIMESTAMP, (column) => column.notNull())
		.addColumn("created_at", MS_TIMESTAMP, stampedNow)
		.addUniqueConstraint("revisions_entry_locale_version_key", ["entry_id", "locale", "version"])
		.execute();
	await db.schema
		.withSchema("revisions")
		.createIndex("revisions_collection_entry_idx")
		.on("revisions")
		.columns(["collection", "entry_id"])
		.execute();
}

export const initial: Migration = { name: "0001-initial", up: createRevisionsSchema };
