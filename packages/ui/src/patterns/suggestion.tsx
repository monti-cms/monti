import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, type RefObject, useId, useState } from "react";
import { Button, DiffRemoved, Icon, MontiEyes, ThinkingIndicator } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { isComposingKey } from "../lib/keyboard.ts";
import { useOverlayHost } from "../lib/overlay-host.tsx";
import { SurfaceProvider } from "../lib/surface.tsx";
import { fieldGroupFocus, firstClick, focusRing } from "../lib/utils.ts";
import { ChatItem, ChatThread } from "./chat-thread.tsx";

// 제안 하나를 그 자리에서 다루는 부품들. 본문 속 표시(SuggestedText)와, 그것이나 글 설정의 고리를 누르면 뜨는 제안 창(SuggestionCard).
// 대화 속에서 수락하거나 거절하는 카드는 ProposalCard가 맡는다.

export interface SuggestedTextProps {
	/** 제안 번호. 본문과 대화 · 카드가 같은 번호로 서로를 가리킨다. */
	number: number;
	/** 지울 글. 있으면 취소선으로 선다(문장 바꾸기). */
	before?: ReactNode;
	/** 넣거나 고칠 글. 있으면 ai-text 글자에 ai-soft 면을 깔고 선다. 둘 다 없으면 번호만 넣을 자리에 선다(문장 넣기). */
	text?: ReactNode;
	/** 제안 창이 이 제안을 보고 있으면 넣을 글의 면이 한 단계 짙어진다(ai-fill). */
	active?: boolean;
	onOpen: () => void;
	/** 번호 단추. 창이 닫히면 초점이 돌아올 자리로 쓸 수 있다. */
	ref?: RefObject<HTMLButtonElement | null>;
}

/**
 * 본문 속 AI 제안 표시. 지울 글은 흐린 글자에 빨간 취소선, 넣을 글은 밑줄 없는 ai-text 글자에 옅은 ai-soft 면, 끝에 ai-text 번호가 붙는다.
 * 넣을 글이 없으면(문장 넣기) 번호만 넣을 자리에 선다. 취소선부터 번호까지 어디를 눌러도 제안 창이 열린다.
 * 누르는 글은 번호 단추의 라벨이라 줄이 바뀌어도 본문처럼 흐르고, 키보드로는 번호 단추 하나에만 선다.
 */
export function SuggestedText({ number, before, text, active = false, onOpen, ref }: SuggestedTextProps) {
	const uiText = useUiMessages();
	const id = useId();
	return (
		<label htmlFor={id} data-slot="suggested-text" data-active={active || undefined} className="cursor-pointer">
			{before === undefined ? null : <DiffRemoved>{before}</DiffRemoved>}
			{before === undefined || text === undefined ? null : " "}
			{text === undefined ? null : (
				<ins className="rounded-mark bg-ai-soft in-data-active:bg-ai-fill box-decoration-clone text-ai-text no-underline">
					{text}
				</ins>
			)}
			<sup className="relative ms-0.5 me-0.5">
				<button
					ref={ref}
					id={id}
					type="button"
					data-slot="suggested-text-number"
					aria-label={uiText.suggestionNumber(number)}
					aria-expanded={active}
					aria-haspopup="dialog"
					onClick={onOpen}
					className={`cursor-pointer rounded-mark text-ai-text text-type-label before:absolute before:-inset-2 before:content-[''] ${focusRing}`}
				>
					{number}
				</button>
			</sup>
		</label>
	);
}

export interface SuggestionCardProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** 창이 곁에 뜰 요소(본문의 문단, 글 설정의 칸). */
	anchor: RefObject<Element | null>;
	/** 뜨는 쪽. 본문은 문단 아래(`bottom`), 글 설정은 아래 칸을 가리지 않게 패널 왼쪽(`left`)이다. */
	side?: "bottom" | "left";
	/** 지금 제안의 차례(1부터)와 모든 제안 수. 본문과 글 설정을 한 줄로 센다. 하나뿐이면 넘기는 단추가 서지 않는다. */
	index: number;
	total: number;
	onPrevious: () => void;
	onNext: () => void;
	onReject: () => void;
	onAccept: () => void;
	/** 지금 제안의 id. 이어서 부탁하는 칸은 제안이 바뀌면 빈다: 쓰던 글이 다른 제안으로 넘어가지 않는다. */
	proposalId: string;
	/** Monti가 다시 생각하는 중이면 대화 끝에 `생각하는 중`이 서고, 수락이 흐려지고 이어서 부탁할 수 없다. */
	busy?: boolean;
	onFollowUp: (text: string) => void;
	/** 붙잡이 글의 id: 지금 차례를 연 사람의 글(이어 부탁한 말). 답이 흘러드는 동안 이 글이 화면에 머문다(`ChatThread`). */
	anchorId?: string;
	/** 이 제안을 두고 나눈 대화(`ChatItem` 안의 `ChatMessage`들). 아직 없으면 비운다. 바뀐 글은 바로 곁에 보이므로 창에는 다시 적지 않는다. */
	children?: ReactNode;
}

/**
 * 제안 하나를 두고 Monti와 대화하는 창. Monti 창과 같은 틀 바탕에 shadow-float을 쓴다.
 * 머리 줄은 눈 · ‹ 1 / N › · 거절 · 수락, 바닥은 이어서 부탁하기 칸이고 대화는 그 사이에 쌓인다. 답하는 단추가 위에 있어 대화가 길어져도 제자리에 선다.
 * Escape나 바깥 클릭으로 닫힌다.
 */
export function SuggestionCard({
	open,
	onOpenChange,
	anchor,
	side = "bottom",
	index,
	total,
	onPrevious,
	onNext,
	onReject,
	onAccept,
	proposalId,
	busy = false,
	onFollowUp,
	anchorId,
	children,
}: SuggestionCardProps) {
	const uiText = useUiMessages();
	const host = useOverlayHost();
	// 쓰던 글은 창을 닫았다 열어도 남게 여기에 두고(창을 닫으면 안의 칸은 사라진다), 제안이 바뀔 때만 비운다.
	const [draft, setDraft] = useState("");
	const [draftOf, setDraftOf] = useState(proposalId);
	if (draftOf !== proposalId) {
		setDraftOf(proposalId);
		setDraft("");
	}
	const send = () => {
		if (draft.trim() === "" || busy) return;
		onFollowUp(draft.trim());
		setDraft("");
	};
	return (
		<PopoverPrimitive.Root open={host.open ?? open} onOpenChange={(next) => onOpenChange(next)}>
			<PopoverPrimitive.Portal container={host.container}>
				<PopoverPrimitive.Positioner
					anchor={anchor}
					side={side}
					align="start"
					// 왼쪽은 패널의 안쪽 여백(20px)을 건너 패널 밖 12px에 선다.
					sideOffset={side === "left" ? 32 : 10}
					positionMethod="fixed"
					collisionPadding={16}
					className="isolate"
				>
					<PopoverPrimitive.Popup
						data-slot="suggestion-card"
						data-monti-surface="frame"
						initialFocus={false}
						className="data-open:fade-in-0 data-closed:fade-out-0 flex max-h-(--available-height) w-96 flex-col rounded-around-3 bg-frame p-3 font-sans text-ink shadow-float outline-hidden motion-safe:duration-100 motion-safe:data-closed:animate-out motion-safe:data-open:animate-in"
					>
						<PopoverPrimitive.Title className="sr-only">
							{uiText.proposal} {index} / {total}
						</PopoverPrimitive.Title>
						<header className="flex h-7 flex-none items-center gap-1">
							<MontiEyes size="sm" />
							{total > 1 ? (
								<div className="ms-1 flex flex-none items-center">
									<Button variant="quiet" size="sm" iconOnly aria-label={uiText.previousProposal} onClick={onPrevious}>
										<Icon icon={ChevronLeft} />
									</Button>
									<span className="px-1 text-ink-soft text-type-label tabular-nums">
										{index} / {total}
									</span>
									<Button variant="quiet" size="sm" iconOnly aria-label={uiText.nextProposal} onClick={onNext}>
										<Icon icon={ChevronRight} />
									</Button>
								</div>
							) : null}
							<span className="flex-1" />
							<Button variant="quiet" size="sm" onClick={firstClick(onReject)}>
								{uiText.reject}
							</Button>
							<Button variant="primary" size="sm" disabled={busy} onClick={firstClick(onAccept)}>
								{uiText.accept}
							</Button>
						</header>
						{children || busy ? (
							// 대화는 Monti 창과 같은 자리에 선다: 창 끝에서 12px.
							<div className="-mx-3 flex max-h-80 min-h-0 flex-col">
								<ChatThread label={uiText.proposalChat} anchorId={anchorId}>
									<SurfaceProvider value="frame">{children}</SurfaceProvider>
									{busy ? (
										<ChatItem messageId="suggestion-thinking">
											<ThinkingIndicator label={uiText.thinking} />
										</ChatItem>
									) : null}
								</ChatThread>
							</div>
						) : (
							<div className="h-3 flex-none" />
						)}
						<form
							className="flex-none"
							onSubmit={(event) => {
								event.preventDefault();
								send();
							}}
						>
							<div
								className={`flex h-8 min-w-0 items-center rounded-control border border-transparent bg-block ps-3 pe-0.75 transition-colors ${fieldGroupFocus}`}
							>
								<input
									value={draft}
									onChange={(event) => setDraft(event.target.value)}
									onKeyDown={(event) => {
										// 조합 중(한글 입력기)의 Enter는 글자를 확정할 뿐이라 보내지 않는다.
										if (event.key === "Enter" && isComposingKey(event)) {
											event.preventDefault();
										}
									}}
									placeholder={uiText.followUp}
									aria-label={uiText.followUp}
									disabled={busy}
									className="h-full min-w-0 flex-1 bg-transparent text-ink text-type-menu outline-none placeholder:text-ink-soft disabled:cursor-not-allowed"
								/>
								<Button
									type="submit"
									variant="quiet"
									size="xs"
									iconOnly
									aria-label={uiText.send}
									disabled={busy || draft.trim() === ""}
								>
									<Icon icon={ArrowUp} size="sm" />
								</Button>
							</div>
						</form>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
