import { Maximize2 } from "lucide-react";
import type { ReactNode } from "react";
import { AiMark, Button, Icon, MontiMotion, ThinkingIndicator } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";
import { ChatItem, ChatThread } from "./chat-thread.tsx";
import { FloatingPanel } from "./floating-panel.tsx";

export interface AiChatSuggestion {
	label: string;
	onSelect: () => void;
}

export interface AiChatPanelProps {
	/** 머리 줄의 대화 이름(`새 대화` 또는 지금 대화의 주제). 아이콘 없이 글자만 선다. */
	title?: ReactNode;
	/** 머리 줄 오른쪽(닫기 앞)의 버튼들: 새 대화 · 더보기. */
	headerActions?: ReactNode;
	/** 닫기 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onClose?: () => void;
	/** 별도 에이전트 페이지로 크게 펼칠 때. 주면 닫기 버튼 앞에 확장(⤢) 버튼이 선다. */
	onExpand?: () => void;
	expandLabel?: string;
	/** 아직 나눈 말이 없을 때. 대화 대신 가운데에 Monti와 첫 질문 제안이 선다. */
	empty?: boolean;
	emptyTitle?: ReactNode;
	emptyDescription?: ReactNode;
	/** 빈 대화의 첫 질문 제안. 누르면 그 말을 보내는 것은 `onSelect`가 맡는다. */
	suggestions?: readonly AiChatSuggestion[];
	/** AI가 답을 만드는 중이면 대화 끝에 생각하는 알약이 선다. */
	thinking?: boolean;
	thinkingLabel?: ReactNode;
	/** 바닥 칸: 보내기 칸(`ChatInput`). */
	footer?: ReactNode;
	/** 대화 글들(`ChatItem`). 대화 칸이 이들을 감싸 스크롤한다. */
	children?: ReactNode;
}

/**
 * Monti AI 대화 패널. 떠 있는 패널(FloatingPanel) 위에 머리 줄(대화 이름 · 버튼 · 닫기), 대화 칸, 보내기 칸이 선다.
 * Monti 표시는 여는 알약 · 빈 대화의 Monti가 맡으므로 머리 줄에는 대화 이름만 둔다.
 * 대화 칸은 패널 본문을 다 채우고 제 안에서 스크롤한다. 빈 대화에서는 가만히 숨 쉬는 Monti와 인사가 가운데 서고,
 * 첫 질문 제안 줄들이 보내기 칸 바로 위에 선다.
 */
export function AiChatPanel({
	title = "새 대화",
	headerActions,
	onClose,
	onExpand,
	expandLabel = "에이전트 페이지로 크게 보기",
	empty = false,
	emptyTitle = "안녕하세요, monti예요",
	emptyDescription = "무엇을 도와드릴까요?",
	suggestions,
	thinking = false,
	thinkingLabel = "생각하는 중",
	footer,
	children,
}: AiChatPanelProps) {
	const actions =
		headerActions || onExpand ? (
			<>
				{headerActions}
				{onExpand ? (
					<Button variant="quiet" size="sm" iconOnly aria-label={expandLabel} onClick={onExpand}>
						<Icon icon={Maximize2} size="sm" />
					</Button>
				) : null}
			</>
		) : undefined;
	return (
		<FloatingPanel
			title={title}
			headerActions={actions}
			onClose={onClose}
			footer={footer}
			width="md"
			scroll="none"
			surface="floating"
		>
			{empty ? (
				<div data-slot="ai-chat-empty" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
					<div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
						<MontiMotion variant="logo" state="idle" size="lg" />
						<h3 className="m-0 mt-4 text-type-heading">{emptyTitle}</h3>
						{emptyDescription ? <p className="m-0 text-label text-type-body">{emptyDescription}</p> : null}
					</div>
					{suggestions && suggestions.length > 0 ? (
						<ul
							data-slot="ai-chat-suggestions"
							aria-label="이렇게 물어보세요"
							className="m-0 flex list-none flex-col gap-2 px-4 pb-3"
						>
							{suggestions.map((suggestion) => (
								<li key={suggestion.label}>
									<button
										type="button"
										onClick={suggestion.onSelect}
										className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface-0 px-4 text-start font-semibold text-ink text-type-control hover:bg-hover ${focusRing}`}
									>
										<AiMark />
										<span className="truncate">{suggestion.label}</span>
									</button>
								</li>
							))}
						</ul>
					) : null}
				</div>
			) : (
				<ChatThread>
					{children}
					{thinking ? (
						<ChatItem messageId="monti-thinking">
							<ThinkingIndicator label={thinkingLabel} />
						</ChatItem>
					) : null}
				</ChatThread>
			)}
		</FloatingPanel>
	);
}
