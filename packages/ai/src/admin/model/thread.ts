import { isToolUIPart, type UIMessage } from "ai";
import type { ToolPart } from "./approvals.ts";

/** AI 답 한 토막: 승인 없이 한 일, 글, 승인 요청 순서로 선다. 답은 이런 토막들이 이어진 것이다. */
export interface AnswerBlock {
	/** 답 안에서 토막이 시작하는 파트의 자리. 뒤에 파트가 더 붙어도 바뀌지 않는다. */
	at: number;
	tools: ToolPart[];
	text: string;
	approvals: ToolPart[];
}

/** 답의 파트들을 나온 순서를 지키며 토막으로 나눈다. 글 다음에 다시 한 일이 오거나, 승인 요청 다음에 무엇이든 오면 새 토막이다. */
export function answerBlocks(message: UIMessage): AnswerBlock[] {
	const blocks: AnswerBlock[] = [];
	const blockFor = (at: number, fits: (block: AnswerBlock) => boolean): AnswerBlock => {
		const last = blocks.at(-1);
		if (last !== undefined && fits(last)) return last;
		const next: AnswerBlock = { at, tools: [], text: "", approvals: [] };
		blocks.push(next);
		return next;
	};
	for (const [at, part] of message.parts.entries()) {
		if (part.type === "text" && part.text.trim() !== "") {
			const block = blockFor(at, (last) => last.approvals.length === 0);
			block.text = block.text === "" ? part.text : `${block.text}\n\n${part.text}`;
		} else if (isToolUIPart(part)) {
			if (part.approval !== undefined) blockFor(at, () => true).approvals.push(part);
			else blockFor(at, (last) => last.text === "" && last.approvals.length === 0).tools.push(part);
		}
	}
	return blocks;
}

/** 승인 없이 도는 도구가 아직 끝나지 않았는지. */
export function isToolRunning(part: ToolPart): boolean {
	return part.state === "input-streaming" || part.state === "input-available";
}

/** 답이 흐르는 동안 대화 끝에 `생각하는 중`을 보일지: 흘러드는 글이나 실행 중인 도구가 이미 진행을 알리면 보이지 않는다. */
export function isThinking(messages: readonly UIMessage[]): boolean {
	const last = messages.at(-1);
	if (last?.role !== "assistant") return true;
	const part = last.parts.at(-1);
	if (part === undefined) return true;
	if (part.type === "text") return part.text === "" || part.state === "done";
	return !(isToolUIPart(part) && part.approval === undefined && isToolRunning(part));
}
