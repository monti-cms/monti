import type { AdminPluginApi } from "@monti-cms/admin";
import type { UIMessage } from "ai";
import type { AiClient, AiClientConversationSummary } from "../../client/types.ts";
import type { Decisions } from "../model/approvals.ts";

export type Invalidate = AdminPluginApi["invalidate"];

/**
 * 지금 도는 일. `creating`은 첫 메시지를 보낼 대화를 만드는 중, `streaming`은 답이 흐르는 중(멈출 수 있다),
 * `syncing`은 실패한 뒤 서버에 저장된 대화를 확인하는 중이다.
 */
type RunPhase = "creating" | "streaming" | "syncing";

interface ConversationListState {
	status: "idle" | "loading" | "ready" | "error";
	items: readonly AiClientConversationSummary[];
}

export interface ChatState {
	list: ConversationListState;
	/** 열린 대화. 아직 만들지 않은 새 대화면 `null`이다. */
	activeId: string | null;
	thread: { status: "ready" | "loading" | "error"; messages: readonly UIMessage[] };
	run: RunPhase | null;
	/** 입력칸의 글. 팝업과 페이지가 함께 쓴다. */
	draft: string;
	/** 승인 상자에서 고른 답. 모두 고르면 한꺼번에 보내고, 답이 끝날 때까지 남아 있다. */
	decisions: Decisions;
	/** 마지막 메시지 · 승인을 보내다 난 오류. 화면은 원문을 보이지 않고 정한 문구로 바꾼다. */
	runError: unknown;
	deletingId: string | null;
	deleteError: unknown;
}

/** 플러그인 인스턴스 하나의 대화 상태와 동작. `Monti` 팝업과 `에이전트` 페이지가 하나를 함께 쓴다. */
export interface ChatStore {
	getState(): ChatState;
	subscribe(listener: () => void): () => void;
	/** 대화 목록을 새로 읽는다. 이미 읽는 중이면 그 요청을 기다린다. */
	loadList(): Promise<void>;
	/** 저장된 대화를 연다. 흐르던 답은 멈춘다. */
	open(id: string): Promise<void>;
	/** 열지 못한 대화를 다시 읽는다. */
	reopen(): Promise<void>;
	startNew(): void;
	setDraft(text: string): void;
	send(text: string, invalidate: Invalidate): Promise<void>;
	decide(approvalId: string, approved: boolean, invalidate: Invalidate): Promise<void>;
	stop(): void;
	remove(id: string): Promise<void>;
}

/** 스토어의 부분들이 함께 쓰는 것: 클라이언트와 상태 읽기 · 쓰기. */
export interface StoreCore {
	client: AiClient;
	get(): ChatState;
	set(change: Partial<ChatState>): void;
}
