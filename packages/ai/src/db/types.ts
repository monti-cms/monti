import type { UIMessage } from "ai";
import type { ColumnType, Generated, JSONColumnType } from "kysely";

/** `timestamptz` 열: `Date`로 읽고, 넣을 때는 생략하면 `now()`가 들어간다. */
type CreatedTimestamp = ColumnType<Date, Date | string | undefined, Date | string>;

/** null을 허용하는 열: 값이나 null로 읽고, 넣을 때는 생략할 수 있다. */
type Nullable<T> = ColumnType<T | null, T | null | undefined, T | null>;

/** AI 기본 설정. 행은 하나뿐이며 `id`는 언제나 `true`다. */
interface SettingsTable {
	id: Generated<boolean>;
	/** 코어 `public.api_keys(id)`를 가리킨다. 그 키가 지워지면 null이 된다. */
	key_id: Nullable<string>;
	model: Nullable<string>;
	model_service: Nullable<string>;
	model_base_url: Nullable<string>;
}

interface ConversationsTable {
	id: string;
	title: Generated<string>;
	created_at: CreatedTimestamp;
	updated_at: CreatedTimestamp;
}

/** 대화의 `UIMessage` 하나. 같은 대화 안에서 `position`은 겹치지 않는다. */
interface MessagesTable {
	id: string;
	conversation_id: string;
	position: number;
	role: "user" | "assistant";
	/** `UIMessage["parts"]`를 담는 `jsonb` 열: JSON 텍스트로 쓴다. */
	parts: JSONColumnType<unknown[]>;
	created_at: CreatedTimestamp;
}

/** `ai` 스키마의 고정 테이블 3개. 스키마 한정 이름으로 조회한다. */
export type AiDatabase = {
	"ai.settings": SettingsTable;
	"ai.conversations": ConversationsTable;
	"ai.messages": MessagesTable;
};

/** 대화 목록의 한 줄. */
export interface ConversationSummary {
	id: string;
	title: string;
	createdAt: Date;
	updatedAt: Date;
}

/** 대화 하나와 그 `UIMessage`들, `position` 순. */
export interface ConversationDetail extends ConversationSummary {
	messages: UIMessage[];
}

/** 모델을 고른 키의 연결 대상. 비밀값과 이름은 포함하지 않는다. */
export interface AiKeyTarget {
	service: string;
	baseUrl: string | null;
}

export interface AiSettings {
	keyId: string | null;
	model: string | null;
}

export interface UpdateAiSettingsInput {
	keyId?: string | null;
	model?: string | null;
	/** 화면이 모델을 고를 때 확인한 연결 대상. 이 값이 현재와 다르면 충돌이다. */
	expectedKeyTarget?: AiKeyTarget;
}
