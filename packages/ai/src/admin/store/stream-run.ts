import { DefaultChatTransport, getToolName, isToolUIPart, readUIMessageStream, type UIMessage } from "ai";
import type { AiClient } from "../../client/types.ts";
import { invalidationScopesForTool } from "../model/invalidation.ts";
import type { Invalidate } from "./types.ts";

export interface StreamRunInput {
	client: AiClient;
	conversationId: string;
	/** 보낼 대화. 마지막이 사용자 메시지면 새 메시지를, AI 메시지면 거기 적힌 승인 답을 보낸다. */
	messages: readonly UIMessage[];
	signal: AbortSignal;
	/** 서버가 받아들였을 때(HTTP 200). 서버는 실행 전에 저장하므로 보낸 것은 이미 저장되어 있다. */
	onAccepted(): void;
	/** 답이 자랄 때마다 지금까지의 AI 메시지. */
	onMessage(message: UIMessage): void;
	invalidate: Invalidate;
}

/** 이번에 승인해 보낸 요청들의 `approvalId`. */
function approvedIds(message: UIMessage | undefined): Set<string> {
	const parts = message?.role === "assistant" ? message.parts.filter(isToolUIPart) : [];
	return new Set(
		parts.flatMap((part) => (part.state === "approval-responded" && part.approval.approved ? [part.approval.id] : [])),
	);
}

/**
 * 대화를 실행해 답을 끝까지 읽는다. 이번에 승인한 쓰기 도구가 완료되는 순간 그 리소스의 캐시를 한 번 무효화한다. 중단하면
 * 아직 읽지 않은 답은 버리고 조용히 끝나고, 서버가 거절하거나 답 도중에 오류가 오면 던진다.
 */
export async function streamRun(input: StreamRunInput): Promise<void> {
	const { client, conversationId, messages, signal } = input;
	const last = messages.at(-1);
	const waiting = approvedIds(last);
	const transport = new DefaultChatTransport(client.chatTransportOptions({ conversationId }));
	const stream = await transport.sendMessages({
		chatId: conversationId,
		messages: [...messages],
		trigger: "submit-message",
		messageId: undefined,
		abortSignal: signal,
	});
	if (signal.aborted) return;
	input.onAccepted();
	const failures: unknown[] = [];
	const answers = readUIMessageStream({
		message: last?.role === "assistant" ? structuredClone(last) : undefined,
		stream,
		// 오류 앞에 도착한 답까지 모두 읽은 뒤에 던지도록 모아 둔다.
		onError: (error) => failures.push(error),
	});
	for await (const message of answers) {
		if (signal.aborted) return;
		input.onMessage(message);
		for (const part of message.parts) {
			if (!isToolUIPart(part) || part.state !== "output-available" || part.preliminary) continue;
			if (part.approval && waiting.delete(part.approval.id)) {
				void input.invalidate(...invalidationScopesForTool(getToolName(part)));
			}
		}
	}
	if (failures.length > 0 && !signal.aborted) throw failures[0];
}
