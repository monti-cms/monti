import type { Database, Monti, startMonti } from "@monti-cms/core";
import type { UIMessage, UIMessageChunk } from "ai";
import type { Kysely } from "kysely";
import type { AiDatabase, ConversationDetail, ConversationSummary } from "../db/types";
import type { AiModelInfo } from "../providers/types";
import type { BuiltTools } from "../tools/types";

export type { AiModelInfo, ConversationDetail, ConversationSummary };

/** `startMonti`가 돌려준 엔진. */
export type StartedMonti = ReturnType<typeof startMonti>;

/** 코어 엔진의 리소스 이름. */
export type CoreResourceName = Exclude<keyof Monti, "spec" | "transaction" | "dryRun" | "onEvent">;

/** 코어 작업 경로 `<resource>.<action>`. */
export type CoreOperationPath = {
	[K in CoreResourceName]: `${K}.${Extract<keyof Monti[K], string>}`;
}[CoreResourceName];

/** 도구에서 뺄 대상: 코어 작업 경로, `<resource>.*`, 또는 플러그인 작업 경로. */
export type AiExcludeTarget = CoreOperationPath | `${CoreResourceName}.*` | (string & {});

export interface AiPluginOptions {
	/** LLM 도구 노출과 실행에서 제외할 `<resource>.<action>` 또는 `<resource>.*` 목록. */
	exclude?: readonly AiExcludeTarget[];
}

export interface StartAiOptions {
	/** `startMonti`에 넘긴 것과 동일한 데이터베이스 연결. */
	db: Kysely<Database>;
	monti: StartedMonti;
}

export interface AiSettings {
	keyId: string | null;
	model: string | null;
}

export interface UpdateAiSettingsInput {
	keyId?: string | null;
	model?: string | null;
}

export interface ToolApprovalDecision {
	approvalId: string;
	approved: boolean;
	reason?: string;
}

export type AiRunInput =
	| { conversationId: string; message: string; keyId?: string; model?: string; signal?: AbortSignal }
	| {
			conversationId: string;
			approvals: readonly ToolApprovalDecision[];
			keyId?: string;
			model?: string;
			signal?: AbortSignal;
	  }
	| { messages: readonly UIMessage[]; keyId?: string; model?: string; signal?: AbortSignal };

export interface CompleteInput {
	prompt: string;
	/** 지정하면 해당 JSON Schema에 맞는 값(선택지·숫자·문자열·객체 등)을 구조화 출력으로 생성·검증한다. */
	schema?: Record<string, unknown>;
	signal?: AbortSignal;
}

export interface MontiAi {
	settings: {
		get(): Promise<AiSettings>;
		update(input: UpdateAiSettingsInput): Promise<AiSettings>;
	};
	models: {
		list(input: { keyId: string; signal?: AbortSignal }): Promise<AiModelInfo[]>;
	};
	conversations: {
		list(): Promise<ConversationSummary[]>;
		create(input?: { title?: string }): Promise<ConversationSummary>;
		get(input: { id: string }): Promise<ConversationDetail>;
		delete(input: { id: string }): Promise<void>;
	};
	run(input: AiRunInput): Promise<ReadableStream<UIMessageChunk>>;
	complete(input: CompleteInput): Promise<{ value: unknown }>;
}

/** `run/`의 함수들이 함께 쓰는 것: `ai` 테이블까지 아는 DB, 엔진, 시작할 때 만든 도구. */
export interface AiEngine {
	db: Kysely<AiDatabase & Database>;
	monti: StartedMonti;
	built: BuiltTools;
}
