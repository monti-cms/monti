import { APICallError, type UIMessage } from "ai";
import { expect, test } from "vitest";
import { AiClientError } from "../../client/error.ts";
import { MESSAGES } from "../messages.ts";
import { pendingApprovals } from "./approvals.ts";
import { formatAiError } from "./error.ts";
import { invalidationScopesForTool } from "./invalidation.ts";
import { filterAiKeys } from "./keys.ts";
import { conversationTitle, deriveConversationTitle } from "./title.ts";
import { describeToolCall } from "./tools.ts";

const said = (text: string): UIMessage => ({ id: "m1", role: "user", parts: [{ type: "text", text }] });

test("AI-ADM-46 저장된 API 키 목록에서 AI 플러그인이 등록한 서비스의 키만 추려 낸다", () => {
	const names = ["openai", "github", "anthropic", "google", "resend", "openrouter"];
	const keys = names.map((service) => ({ id: service, service }));
	const services = names.map((service) => {
		const plugin = service === "github" || service === "resend" ? "@monti-cms/other" : "@monti-cms/ai";
		return { service, label: service, plugin };
	});
	// AI-ADM-46.1
	expect(filterAiKeys(keys, services).map((key) => key.service)).toEqual([
		"openai",
		"anthropic",
		"google",
		"openrouter",
	]);
});

test("AI-ADM-47 메시지 목록에서 아직 답하지 않은 도구 승인 요청만 추출한다", () => {
	const tool = { type: "dynamic-tool", toolName: "entries_publish", toolCallId: "call", input: {} } as const;
	const yes = { id: "answered", approved: true } as const;
	const messages: UIMessage[] = [
		said("발행해 줘"),
		{
			id: "m2",
			role: "assistant",
			parts: [
				{ type: "text", text: "확인할게요" },
				{ ...tool, state: "approval-requested", approval: { id: "first" } },
				{ ...tool, state: "approval-requested", approval: { id: "" } },
				{ ...tool, state: "approval-responded", approval: yes },
				{ ...tool, state: "output-available", approval: yes, output: {} },
				{ ...tool, state: "output-denied", approval: { id: "denied", approved: false } },
				{ ...tool, state: "output-error", approval: yes, errorText: "실패" },
			],
		},
		{
			id: "m3",
			role: "assistant",
			parts: [{ ...tool, state: "approval-requested", approval: { id: "second" } }],
		},
	];
	// AI-ADM-47.1
	expect(pendingApprovals(messages).map((part) => part.approval.id)).toEqual(["first", "second"]);
});

test("AI-ADM-48 도구 이름으로 표시 제목과 위험 작업 여부를 계산한다", () => {
	const danger = ["trash_move", "trash_delete", "entries_unpublish", "revisions_delete"];
	const safe = [
		"entries_list",
		"data_export",
		"entries_move",
		"entries_publish",
		"folders_create",
		"revisions_restore",
	];
	const dangers = (names: string[]) =>
		names.flatMap((name) => [describeToolCall(name, "ko").danger, describeToolCall(name, "en").danger]);
	// AI-ADM-48.1
	expect(new Set(dangers(danger))).toEqual(new Set([true]));
	// AI-ADM-48.2
	expect(new Set(dangers(safe))).toEqual(new Set([false]));
	for (const name of [...danger, ...safe]) {
		// AI-ADM-48.3
		expect(describeToolCall(name, "ko").title).toMatch(/[가-힣]/);
		// AI-ADM-48.3
		expect(describeToolCall(name, "en").title).toMatch(/^[A-Z][a-z ]+$/);
	}
	// AI-ADM-48.4
	expect([describeToolCall("entries_move", "ko"), describeToolCall("entries_move", "en")]).toMatchObject([
		{ title: "글 이동", question: "글을 이동할까요?" },
		{ title: "Move the entries", question: "Move the entries?" },
	]);
});

test("AI-ADM-49 승인 완료된 쓰기 도구 이름으로 무효화할 CMS 캐시 범위를 계산한다", () => {
	const own = ["entries_update", "entries_move", "folders_create", "custom_sync"].map(invalidationScopesForTool);
	const everywhere = ["trash", "entries", "folders", "media"];
	// AI-ADM-49.1
	expect(own).toEqual([["entries"], ["entries"], ["folders"], ["custom"]]);
	// AI-ADM-49.2
	expect(invalidationScopesForTool("entries_publish")).toEqual(["entries", "revisions"]);
	// AI-ADM-49.3
	expect(["trash_move", "trash_restore"].map(invalidationScopesForTool)).toEqual([everywhere, everywhere]);
	// AI-ADM-49.3
	expect(invalidationScopesForTool("trash_delete")).toEqual([...everywhere, "revisions"]);
	// AI-ADM-49.4
	expect(invalidationScopesForTool("revisions_restore")).toEqual(["revisions", "entries"]);
	// AI-ADM-49.5
	expect(invalidationScopesForTool("data_import")).toEqual(["entries", "folders", "media", "templates", "revisions"]);
});

test("AI-ADM-50 제목이 비어 있는 대화에는 첫 사용자 메시지나 기본 이름을 표시한다", () => {
	const messages = [said("  발행 일정\n정리해 줘 ")];
	const inBoth = (title: string, list: UIMessage[]) => [
		conversationTitle({ title }, list, "ko"),
		conversationTitle({ title }, list, "en"),
	];
	// AI-ADM-50.1
	expect(inBoth("저장된 제목", messages)).toEqual(["저장된 제목", "저장된 제목"]);
	// AI-ADM-50.2
	expect(inBoth("", messages)).toEqual(["발행 일정 정리해 줘", "발행 일정 정리해 줘"]);
	// AI-ADM-50.3
	expect(inBoth("", [])).toEqual(["새 대화", "New chat"]);
});

test("AI-ADM-51 첫 메시지에서 대화 제목을 만들 때 공백과 줄바꿈을 정리하고 길이를 제한한다", () => {
	const long = deriveConversationTitle("가나다라마".repeat(10));
	// AI-ADM-51.1
	expect(deriveConversationTitle("  초안\n\n제목 \t 추천해 줘\n")).toBe("초안 제목 추천해 줘");
	// AI-ADM-51.2
	expect(long).toBe(`${"가나다라마".repeat(9)}가나…`);
	// AI-ADM-51.2
	expect(deriveConversationTitle("가".repeat(48))).toBe("가".repeat(48));
});

test("AI-ADM-52 AI 클라이언트 오류와 실행 HTTP 오류와 일반 오류를 코드별 안전한 안내 문구로 바꾸고 원문이나 비밀값을 노출하지 않는다", () => {
	const secret = "<html>sk-api-call-secret</html>";
	const codes = [
		"BAD_REQUEST",
		"UNAUTHORIZED",
		"NOT_FOUND",
		"CONFLICT",
		"PAYLOAD_TOO_LARGE",
		"INTERNAL_ERROR",
	] as const;
	const statuses = [
		[401, "UNAUTHORIZED"],
		[409, "CONFLICT"],
		[413, "PAYLOAD_TOO_LARGE"],
		[500, "INTERNAL_ERROR"],
	] as const;
	const cases = [
		...codes.map((code) => ({ code, error: new AiClientError(400, code, secret) })),
		...statuses.map(([statusCode, code]) => ({
			code,
			error: new APICallError({ message: secret, url: "/api/ai/run", requestBodyValues: {}, statusCode }),
		})),
		{ code: "UNKNOWN" as const, error: new Error("sk-ant-raw-secret") },
	];
	for (const { code, error } of cases) {
		const shown = [formatAiError(error, "ko"), formatAiError(error, "en")];
		// AI-ADM-52.1
		expect(shown).toEqual([MESSAGES.ko.errors[code], MESSAGES.en.errors[code]]);
		// AI-ADM-52.2
		expect(shown.join()).not.toMatch(/sk-api-call-secret|sk-ant-raw-secret|<html>/);
	}
});
