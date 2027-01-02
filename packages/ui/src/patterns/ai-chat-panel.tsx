import { History, Maximize2, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon, MontiMotion, ScrollArea, ThinkingIndicator } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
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
	/** 지난 대화 목록을 열 때. 주면 머리 줄 오른쪽 맨 앞에 기록 버튼이 선다. */
	onHistory?: () => void;
	historyLabel?: string;
	/** 지난 대화 목록을 보고 있으면 기록 버튼이 눌린 채 선다. */
	historyOpen?: boolean;
	/** 새 대화를 시작할 때. 주면 기록 다음에 + 버튼이 선다. */
	onNewChat?: () => void;
	newChatLabel?: string;
	/** 닫기 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onClose?: () => void;
	closeLabel?: string;
	/** 이 대화를 에이전트 페이지에서 크게 볼 때. 주면 닫기 버튼 앞에 크게 보기(⤢) 버튼이 선다. */
	onExpand?: () => void;
	expandLabel?: string;
	/** 아직 나눈 말이 없을 때. 대화 대신 가운데에 Monti와 첫 질문 제안이 선다. */
	empty?: boolean;
	emptyTitle?: ReactNode;
	emptyDescription?: ReactNode;
	/** 빈 대화의 첫 질문 제안. 누르면 그 말을 보내는 것은 `onSelect`가 맡는다. */
	suggestions?: readonly AiChatSuggestion[];
	suggestionsLabel?: string;
	/** AI가 답을 만드는 중이면 대화 끝에 생각하는 알약이 선다. */
	thinking?: boolean;
	thinkingLabel?: ReactNode;
	/** 바닥 칸: 보내기 칸(`ChatInput`). */
	footer?: ReactNode;
	/** 붙잡이 글의 id: 지금 차례를 연 사람의 글. 답이 흘러드는 동안 이 글이 화면에 머문다(`ChatThread`). */
	anchorId?: string;
	/** 대화 대신 본문을 채우는 것: 지난 대화 목록 · 불러오는 중 · 불러오지 못한 안내. 글은 창 제목과 같은 세로줄(20px)에 선다. */
	view?: ReactNode;
	/** 대화 칸의 이름(화면 읽기 프로그램)과, 아래로 멀어졌을 때 뜨는 버튼의 이름. */
	threadLabel?: string;
	latestLabel?: string;
	/** 대화 글들(`ChatItem`). 대화 칸이 이들을 감싸 스크롤한다. */
	children?: ReactNode;
}

/**
 * Monti 창. 떠 있는 패널(FloatingPanel) 위에 머리 줄(대화 이름 · 지난 대화 · 새 대화 · 크게 보기 · 닫기), 대화 칸, 보내기 칸이 선다.
 * Monti 표시는 여는 알약 · 빈 대화의 Monti가 맡으므로 머리 줄에는 대화 이름만 둔다.
 * 대화 칸은 패널 본문을 다 채우고 제 안에서 스크롤한다. 빈 대화에서는 가만히 숨 쉬는 Monti와 인사가 가운데 서고,
 * 첫 질문 제안 줄들이 보내기 칸 바로 위에 선다.
 */
export function AiChatPanel(inputProps: AiChatPanelProps) {
	const uiText = useUiMessages();
	const {
		title = uiText.newChat,
		onHistory,
		historyLabel = uiText.history,
		historyOpen,
		onNewChat,
		newChatLabel = uiText.newChat,
		onClose,
		closeLabel,
		onExpand,
		expandLabel = uiText.expandView,
		empty = false,
		emptyTitle = uiText.hello,
		emptyDescription = uiText.howCanHelp,
		suggestions,
		suggestionsLabel = uiText.suggestions,
		thinking = false,
		thinkingLabel = uiText.thinkingEllipsis,
		footer,
		anchorId,
		view,
		threadLabel,
		latestLabel,
		children,
	} = inputProps;

	const actions =
		onHistory || onNewChat || onExpand ? (
			<>
				{onHistory ? (
					<Button
						variant={historyOpen ? "secondary" : "quiet"}
						size="sm"
						iconOnly
						aria-label={historyLabel}
						aria-pressed={historyOpen}
						onClick={onHistory}
					>
						<Icon icon={History} size="sm" />
					</Button>
				) : null}
				{onNewChat ? (
					<Button variant="quiet" size="sm" iconOnly aria-label={newChatLabel} onClick={onNewChat}>
						<Icon icon={Plus} size="sm" />
					</Button>
				) : null}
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
			closeLabel={closeLabel}
			footer={footer}
			width="md"
			scroll="none"
			surface="floating"
		>
			{view ? (
				<ScrollArea>
					<div data-slot="ai-chat-view" className="px-5 py-4">
						{view}
					</div>
				</ScrollArea>
			) : empty ? (
				<div data-slot="ai-chat-empty" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
					<div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
						<MontiMotion variant="logo" state="idle" size="lg" />
						<h3 className="m-0 mt-4 text-type-heading">{emptyTitle}</h3>
						{emptyDescription ? <p className="m-0 text-ink-soft text-type-body">{emptyDescription}</p> : null}
						{suggestions && suggestions.length > 0 ? (
							<ul
								data-slot="ai-chat-suggestions"
								aria-label={suggestionsLabel}
								className="m-0 mt-6 flex w-full min-w-0 list-none flex-wrap justify-center gap-2 p-0"
							>
								{suggestions.map((suggestion) => (
									<li key={suggestion.label} className="min-w-0 max-w-full">
										<button
											type="button"
											onClick={suggestion.onSelect}
											className={`state-layer inline-flex h-8 max-w-full cursor-pointer items-center rounded-control bg-block px-3 font-medium text-ink text-type-label ${focusRing}`}
										>
											<span className="truncate">{suggestion.label}</span>
										</button>
									</li>
								))}
							</ul>
						) : null}
					</div>
				</div>
			) : (
				<ChatThread anchorId={anchorId} label={threadLabel} latestLabel={latestLabel}>
					{children}
					{thinking ? (
						<ChatItem messageId="monti-thinking">
							{/* 한 일(Trace)과 같은 세로줄에 선다: 첫 일을 시작하면 이 칩이 그 자리에서 일의 줄로 바뀐다. */}
							<ThinkingIndicator label={thinkingLabel} />
						</ChatItem>
					) : null}
				</ChatThread>
			)}
		</FloatingPanel>
	);
}
