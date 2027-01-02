import { isToolUIPart, type ToolSet, type UIMessage } from "ai";

type Part = UIMessage["parts"][number];
type Outcome = { state: "output-available"; output: unknown } | { state: "output-error"; errorText: string };

interface Approval {
	messageId: string;
	approvalId: string;
}

function approvalsOf(messages: UIMessage[]): Map<string, Approval> {
	const approvals = new Map<string, Approval>();
	for (const message of messages) {
		for (const part of message.parts) {
			if (isToolUIPart(part) && part.state === "approval-responded" && part.approval.approved) {
				approvals.set(part.toolCallId, { messageId: message.id, approvalId: part.approval.id });
			}
		}
	}
	return approvals;
}

/** Monti 도구는 buildTools에서 Promise를 반환하는 실행기로 구성된다. */
function trackedTool(definition: ToolSet[string], signal: AbortSignal, observe: (id: string, task: unknown) => void) {
	const execute = definition.execute;
	if (execute === undefined) return definition;
	const tracked: typeof execute = (input, options) => {
		signal.throwIfAborted();
		const task = execute(input, options);
		observe(options.toolCallId, task);
		return task;
	};
	return { ...definition, execute: tracked };
}

function actualPart(
	messageId: string,
	part: Part,
	approvals: Map<string, Approval>,
	outcomes: Map<string, Outcome>,
): Part {
	if (!isToolUIPart(part)) return part;
	if (part.state !== "approval-responded" && part.state !== "output-available" && part.state !== "output-error")
		return part;
	const approval = approvals.get(part.toolCallId);
	const actual = outcomes.get(part.toolCallId);
	if (
		!approval ||
		!actual ||
		approval.messageId !== messageId ||
		part.approval?.id !== approval.approvalId ||
		!part.approval.approved
	)
		return part;
	const accepted = { ...part.approval, approved: true as const };
	if (actual.state === "output-available") {
		if (part.state === "output-available") return part;
		return { ...part, state: "output-available", output: actual.output, errorText: undefined, approval: accepted };
	}
	if (part.state === "output-error" && part.errorText === actual.errorText) return part;
	return { ...part, state: "output-error", errorText: actual.errorText, output: undefined, approval: accepted };
}

/** 스트림의 수명과 분리된 승인 실행의 소유자. 시작한 코어 작업의 실제 결과를 모으고 미실행 도구는 SDK 규칙을 따른다. */
export function startedApprovalTools(
	tools: ToolSet,
	messages: UIMessage[],
	signal: AbortSignal,
	errorText: (error: unknown) => string,
) {
	const approvals = approvalsOf(messages);
	const pending = new Set<Promise<void>>();
	const outcomes = new Map<string, Outcome>();

	function observe(id: string, task: unknown): void {
		if (!approvals.has(id)) return;
		const observed = Promise.resolve(task).then(
			(output) => {
				outcomes.set(id, { state: "output-available", output });
			},
			(error: unknown) => {
				outcomes.set(id, { state: "output-error", errorText: errorText(error) });
			},
		);
		pending.add(observed);
		void observed.then(() => pending.delete(observed));
	}

	function hasStarted(): boolean {
		return pending.size > 0 || outcomes.size > 0;
	}

	async function reconcile(messageList: UIMessage[]): Promise<UIMessage[]> {
		await Promise.all(pending);
		return messageList.map((message) => {
			const parts = message.parts.map((part) => actualPart(message.id, part, approvals, outcomes));
			return parts.every((part, index) => part === message.parts[index]) ? message : { ...message, parts };
		});
	}

	return {
		tools: Object.fromEntries(
			Object.entries(tools).map(([name, definition]) => [name, trackedTool(definition, signal, observe)]),
		),
		hasStarted,
		reconcile,
	};
}
