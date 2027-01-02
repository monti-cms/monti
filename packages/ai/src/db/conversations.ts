import { randomUUID } from "node:crypto";
import { MontiError } from "@monti-cms/core";
import type { UIMessage } from "ai";
import { type Kysely, sql } from "kysely";
import type { AiDatabase, ConversationDetail, ConversationSummary } from "./types";

type ConversationsDb = Kysely<AiDatabase>;

/** 대화 ID의 형식: 하이픈으로 나눈 UUID. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `ai.conversations` 행을 돌려줄 모양으로 바꾼다. */
function summaryOf(row: { id: string; title: string; created_at: Date; updated_at: Date }): ConversationSummary {
	return { id: row.id, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at };
}

function notFound(): MontiError {
	return new MontiError("NOT_FOUND", "이 `id`의 대화가 없습니다");
}

/**
 * 대화 ID를 DB가 돌려주는 것과 같은 소문자 표준 형식으로 바꾼다. 같은 대화를 다른 표기로 불러도 같은 값이 되어, 대화를 잠그는
 * 열쇠로도 쓴다. UUID 형식이 아니면 그 ID의 대화는 없으므로 `NOT_FOUND`다.
 */
export function conversationKey(id: string): string {
	if (!UUID.test(id)) throw notFound();
	return id.toLowerCase();
}

/** 새 대화를 만든다. 제목을 주지 않으면 빈 제목이다. */
export async function createConversation(db: ConversationsDb, title = ""): Promise<ConversationSummary> {
	const row = await db
		.insertInto("ai.conversations")
		.values({ id: randomUUID(), title })
		.returning(["id", "title", "created_at", "updated_at"])
		.executeTakeFirstOrThrow();
	return summaryOf(row);
}

/** 대화 목록, 가장 최근에 갱신된 것부터. */
export async function listConversations(db: ConversationsDb): Promise<ConversationSummary[]> {
	const rows = await db
		.selectFrom("ai.conversations")
		.select(["id", "title", "created_at", "updated_at"])
		.orderBy("updated_at", "desc")
		.orderBy("created_at", "desc")
		.execute();
	return rows.map(summaryOf);
}

/** 대화 하나와 그 메시지들, `position` 순. 없거나 형식이 잘못된 ID면 `NOT_FOUND`다. */
export async function getConversation(db: ConversationsDb, id: string): Promise<ConversationDetail> {
	const row = await db
		.selectFrom("ai.conversations")
		.select(["id", "title", "created_at", "updated_at"])
		.where("id", "=", conversationKey(id))
		.executeTakeFirst();
	if (row === undefined) throw notFound();
	const messages = await db
		.selectFrom("ai.messages")
		.select(["id", "role", "parts"])
		.where("conversation_id", "=", row.id)
		.orderBy("position")
		.execute();
	return { ...summaryOf(row), messages: messages.map(messageOf) };
}

/** `ai.messages` 행의 `UIMessage`. `parts`는 저장할 때 `UIMessage["parts"]`를 그대로 넣은 것이다. */
function messageOf(row: { id: string; role: "user" | "assistant"; parts: unknown[] }): UIMessage {
	return { id: row.id, role: row.role, parts: row.parts as UIMessage["parts"] };
}

/** 대화를 지운다. 메시지도 함께 지워진다. 없거나 형식이 잘못된 ID면 `NOT_FOUND`다. */
export async function deleteConversation(db: ConversationsDb, id: string): Promise<void> {
	const result = await db.deleteFrom("ai.conversations").where("id", "=", conversationKey(id)).executeTakeFirst();
	if (result.numDeletedRows === 0n) throw notFound();
}

/**
 * 바뀐 메시지만 대화 안의 원래 위치에 저장한다. 같은 `id`는 달라진 `parts`만 바꾸고, 새 메시지는 넣는다.
 * 대화의 `updated_at`도 함께 갱신한다.
 */
export async function saveMessages(
	db: ConversationsDb,
	conversationId: string,
	changes: readonly { message: UIMessage; position: number }[],
): Promise<void> {
	const rows = changes.map(({ message, position }) => ({
		id: message.id,
		conversation_id: conversationId,
		position,
		role: message.role as "user" | "assistant",
		parts: JSON.stringify(message.parts),
	}));
	await db.transaction().execute(async (tx) => {
		await tx
			.insertInto("ai.messages")
			.values(rows)
			.onConflict((conflict) =>
				conflict
					.column("id")
					.doUpdateSet((eb) => ({ parts: eb.ref("excluded.parts") }))
					.whereRef("ai.messages.parts", "is distinct from", "excluded.parts"),
			)
			.execute();
		await tx.updateTable("ai.conversations").set({ updated_at: sql`now()` }).where("id", "=", conversationId).execute();
	});
}
