import type { ReactNode } from "react";
import type { Entry } from "../data/types.ts";

// 디자인이 아직 없는 조각들의 자리(plan §1 결정). 모두 지금은 아무것도 그리지 않는다: 디자인이 오면 이 파일의 부품만 채운다.
// 화면은 이미 이 자리에 부품을 놓아 두므로, 채워도 화면 코드는 바뀌지 않는다.

/** AI 채팅(어시스턴트)의 자리: 페이지 머리 끝의 ✦ 버튼과 그것이 여는 채팅 패널. */
export function AssistantSlot(_props: { context?: ReactNode }): ReactNode {
	return null;
}

/** 채팅의 도구 승인 카드 자리(단건은 바로 승인 · 거절, 여러 건은 접이식 목록). */
export function ToolApprovalSlot(_props: {
	requests: readonly { id: string; tool: string; input: unknown }[];
}): ReactNode {
	return null;
}

/** 편집기 저장이 `CONFLICT`로 거절됐을 때의 비교 화면 자리: 내 작업본과 최신본. */
export function ConflictSlot(_props: { mine: Entry; latest: Entry }): ReactNode {
	return null;
}

/** 편집기 여백의 AI 제안 자리: 활성 채팅의 승인 대기 `entries_update`를 본문 옆에 투영한다. */
export function MarginSuggestionSlot(_props: { entryId: string; locale: string }): ReactNode {
	return null;
}

/** 목록 · 미디어의 날짜 열 자리(`updated_at` · `created_at`). 열의 모양이 정해지면 여기서 그린다. */
export function DateColumnSlot(_props: { value: Date; label: string }): ReactNode {
	return null;
}
