import type { Migration, MigrationDb } from "@monti-cms/core";
import { type ColumnDefinitionBuilder, sql } from "kysely";

/** 밀리초 정밀도 시각 열의 타입. */
const MS_TIMESTAMP = sql`timestamptz(3)`;

/** 시각 열은 비울 수 없고, 생략하면 현재 시각을 밀리초로 잘라 기록한다. */
function stampedNow(column: ColumnDefinitionBuilder): ColumnDefinitionBuilder {
	return column.notNull().defaultTo(sql`date_trunc('milliseconds', now())`);
}

/** 조각 테이블: 제목·링크·본문 중 하나는 있어야 하고, 링크 정보는 주소가 있을 때만 담는다. */
async function createItems(db: MigrationDb): Promise<void> {
	await db.schema
		.createTable("inbox.items")
		.addColumn("id", "uuid", (column) => column.primaryKey())
		.addColumn("title", "text")
		.addColumn("link_url", "text")
		.addColumn("link_title", "text")
		.addColumn("link_description", "text")
		.addColumn("link_image", "text")
		.addColumn("link_site_name", "text")
		.addColumn("body", "jsonb")
		.addColumn("tags", sql`text[]`, (column) => column.notNull().defaultTo(sql`'{}'`))
		.addColumn("status", "text", (column) =>
			column.notNull().defaultTo("inbox").check(sql`status in ('inbox', 'archived')`),
		)
		.addColumn("pinned_at", MS_TIMESTAMP)
		.addColumn("created_at", MS_TIMESTAMP, stampedNow)
		.addColumn("updated_at", MS_TIMESTAMP, stampedNow)
		.addCheckConstraint("items_not_empty", sql`title is not null or link_url is not null or body is not null`)
		.addCheckConstraint(
			"items_link_meta_needs_url",
			sql`link_url is not null
				or (link_title is null and link_description is null and link_image is null and link_site_name is null)`,
		)
		.execute();
}

/** 목록 정렬(고정한 조각 먼저, 그다음 만든 순·고친 순)과 태그 필터의 색인. */
async function createItemIndexes(db: MigrationDb): Promise<void> {
	for (const column of ["created_at", "updated_at"] as const) {
		await db.schema
			.createIndex(`items_status_${column}_idx`)
			.on("inbox.items")
			.columns<"status" | `${"created_at" | "updated_at" | "id"} desc`>([
				"status",
				sql`pinned_at desc nulls last`,
				`${column} desc`,
				"id desc",
			])
			.execute();
	}
	await db.schema.createIndex("items_tags_idx").on("inbox.items").using("gin").column("tags").execute();
}

/** 글 연결 테이블. 컬렉션 테이블은 스키마 변경으로 생기고 사라지므로 `entry_id`에는 외래 키를 걸지 않는다. */
async function createItemEntries(db: MigrationDb): Promise<void> {
	await db.schema
		.createTable("inbox.item_entries")
		.addColumn("item_id", "uuid", (column) => column.notNull().references("inbox.items.id").onDelete("cascade"))
		.addColumn("collection", "text", (column) => column.notNull())
		.addColumn("entry_id", "uuid", (column) => column.notNull())
		.addColumn("used_at", MS_TIMESTAMP)
		.addColumn("created_at", MS_TIMESTAMP, stampedNow)
		.addPrimaryKeyConstraint("item_entries_pkey", ["item_id", "collection", "entry_id"])
		.execute();
	await db.schema
		.createIndex("item_entries_entry_idx")
		.on("inbox.item_entries")
		.columns(["collection", "entry_id"])
		.execute();
}

/** `inbox` 스키마에 조각과 글 연결 테이블을 만든다. `search_path`는 변경하지 않는다. */
async function createInboxSchema(db: MigrationDb): Promise<void> {
	await db.schema.createSchema("inbox").execute();
	await createItems(db);
	await createItemIndexes(db);
	await createItemEntries(db);
}

export const initial: Migration = { name: "0001-initial", up: createInboxSchema };
