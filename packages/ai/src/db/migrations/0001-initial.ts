import type { Migration } from "@monti-cms/core";
import { type Kysely, sql } from "kysely";

// ai.md 3절 그대로다. `search_path`는 건드리지 않고 모든 이름을 `ai` 스키마로 한정한다.

/** 기본 키·모델 1쌍과 공통 지침. 가리키던 API 키가 지워지면 `key_id`가 비워진다. */
async function createSettings(db: Kysely<unknown>): Promise<void> {
	await db.schema
		.withSchema("ai")
		.createTable("settings")
		.addColumn("id", "boolean", (column) => column.primaryKey().defaultTo(true))
		.addColumn("key_id", "text", (column) => column.references("public.api_keys.id").onDelete("set null"))
		.addColumn("model", "text")
		.addColumn("instructions", "text", (column) => column.notNull().defaultTo(""))
		.execute();
	// 설정은 하나뿐이다: 모든 행이 같은 값(`true`)을 갖는 고유 색인이라 두 번째 행은 들어갈 수 없다.
	await db.schema.createIndex("settings_single_row").unique().on("ai.settings").expression(sql`(true)`).execute();
	await sql`insert into ai.settings default values`.execute(db);
}

async function createConversations(db: Kysely<unknown>): Promise<void> {
	await db.schema
		.withSchema("ai")
		.createTable("conversations")
		.addColumn("id", "uuid", (column) => column.primaryKey())
		.addColumn("title", "text", (column) => column.notNull().defaultTo(""))
		.addColumn("created_at", "timestamptz", (column) => column.notNull().defaultTo(sql`now()`))
		.addColumn("updated_at", "timestamptz", (column) => column.notNull().defaultTo(sql`now()`))
		.execute();
}

/** 대화를 지우면 그 메시지도 함께 지워진다. 같은 대화 안에서 `position`은 겹칠 수 없다. */
async function createMessages(db: Kysely<unknown>): Promise<void> {
	await db.schema
		.withSchema("ai")
		.createTable("messages")
		.addColumn("id", "uuid", (column) => column.primaryKey())
		.addColumn("conversation_id", "uuid", (column) =>
			column.notNull().references("ai.conversations.id").onDelete("cascade"),
		)
		.addColumn("position", "integer", (column) => column.notNull())
		.addColumn("role", "text", (column) => column.notNull())
		.addColumn("parts", "jsonb", (column) => column.notNull())
		.addColumn("created_at", "timestamptz", (column) => column.notNull().defaultTo(sql`now()`))
		.addUniqueConstraint("messages_conversation_id_position_key", ["conversation_id", "position"])
		.execute();
}

/** `ai` 스키마와 고정 테이블 3개를 참조되는 테이블부터 만든다. */
async function createAiTables(db: Kysely<unknown>): Promise<void> {
	await db.schema.createSchema("ai").execute();
	await createSettings(db);
	await createConversations(db);
	await createMessages(db);
}

export const initial: Migration = { name: "0001-initial", up: createAiTables };
