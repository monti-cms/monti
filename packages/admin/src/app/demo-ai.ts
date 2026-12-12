import type { ThreadEntry } from "@monti-cms/shared-ui";
import type { Doc, Entry } from "../data/types.ts";

// 데모의 AI 상태(더미): 실제 AI 연결 전까지 편집기가 그릴 제안 · 대화 · AI가 채운 값. 화면은 props로만 받는다.

/** 본문의 글 조각 하나에 대한 제안: 블록 id, 그 블록 content의 몇째 조각인지, 바꾸기 전과 뒤. */
export interface DemoSuggestion {
	n: number;
	title: string;
	blockId: string;
	inline: number;
	before: string;
	after: string;
	thread: ThreadEntry[];
}

/** 말투를 부드럽게 바꾼 글(데모 규칙: "~입니다" → "~이에요"). */
const soften = (text: string) =>
	text
		.replace(/입니다/g, "이에요")
		.replace(/습니다/g, "어요")
		.replace(/합니다/g, "해요");

/** 본문에서 마크 없는 글 조각 가운데 "~니다"가 든 것을 세 개까지 골라 제안으로 만든다. */
export function demoSuggestions(doc: Doc | undefined): DemoSuggestion[] {
	const found: DemoSuggestion[] = [];
	for (const block of doc?.blocks ?? []) {
		if (block.type !== "paragraph") continue;
		for (const [inline, item] of (block.content ?? []).entries()) {
			if (found.length >= 3) return found;
			if (item.type !== "text" || item.marks !== undefined || soften(item.text) === item.text) continue;
			const n = found.length + 1;
			found.push({
				n,
				title: "말투 부드럽게",
				blockId: block.id,
				inline,
				before: item.text,
				after: soften(item.text),
				thread: [
					{
						id: `${n}-1`,
						who: "monti",
						time: "방금",
						change: { before: item.text, after: soften(item.text) },
						text: "'~니다'체를 '~요'체로 바꿨어요. 뜻은 그대로예요.",
					},
				],
			});
		}
	}
	return found;
}

/** 채팅의 데모 대화. */
export const DEMO_CHAT: readonly { from: "user" | "monti"; text: string }[] = [
	{ from: "user", text: "첫 문단 톤이 너무 딱딱하지 않아?" },
	{ from: "monti", text: "조금 딱딱해요. 부드럽게 바꿀 곳을 본문에 표시했어요." },
];

/** AI가 채운 요약(데모). */
export const demoSummary = (entry: Entry) => `${String(entry.fields.title ?? "")}을 짧게 소개하는 글.`;
