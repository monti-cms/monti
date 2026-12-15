import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, type RefObject, useState } from "react";
import { Button, Icon, MontiEyes } from "../foundation.ts";
import { useSheetOverlay } from "../lib/sheet-overlay.tsx";
import { fieldGroupFocus, focusRing } from "../lib/utils.ts";

// 본문 속 AI 제안의 부품들. 본문 속 표시(SuggestedText)와 표시를 누르면 뜨는 제안 창(SuggestionCard).
// 대화 속에서 받거나 버리는 상자는 ToolApprovalCard가 맡는다.

export interface SuggestedTextProps {
	/** 제안 번호. 본문과 대화 · 카드가 같은 번호로 서로를 가리킨다. */
	number: number;
	/** 지울 글. 있으면 취소선으로 선다(문장 바꾸기). */
	before?: ReactNode;
	/** 넣거나 고칠 글. 있으면 ai-text 글자에 ai-soft 면을 깔고 선다. 둘 다 없으면 번호만 넣을 자리에 선다(문장 넣기). */
	text?: ReactNode;
	/** 카드가 이 제안을 보고 있으면 넣을 글에 옅은 바탕이 깔린다. */
	active?: boolean;
	onOpen: () => void;
	/** 번호 단추. 카드가 이 단추 곁에 뜬다. */
	ref?: RefObject<HTMLButtonElement | null>;
}

/**
 * 본문 속 AI 제안 표시. 지울 글은 흐린 취소선, 넣을 글은 밑줄 없는 ai-text 글자에 옅은 ai-soft 면, 끝에 ai-text 번호가 붙는다.
 * 넣을 글이 없으면(문장 넣기) 번호가 넣을 자리 앞에 선다. 번호를 누르면(또는 넣을 글을 누르면) 제안 카드가 열린다.
 */
export function SuggestedText({ number, before, text, active = false, onOpen, ref }: SuggestedTextProps) {
	const marker = (
		<sup className="relative ms-0.5 me-0.5">
			<button
				ref={ref}
				type="button"
				data-slot="suggested-text-number"
				aria-label={`제안 ${number} 보기`}
				aria-expanded={active}
				onClick={onOpen}
				className={`cursor-pointer rounded-mark text-ai-text text-type-label before:absolute before:-inset-2 before:content-[''] ${focusRing}`}
			>
				{number}
			</button>
		</sup>
	);
	const insertOnly = before === undefined && text === undefined;
	return (
		<span data-slot="suggested-text" data-active={active || undefined}>
			{insertOnly ? marker : null}
			{before === undefined ? null : <del className="text-ink-soft line-through">{before}</del>}
			{text === undefined ? null : (
				<ins className="rounded-mark bg-ai-soft in-data-active:bg-selected box-decoration-clone text-ai-text no-underline">
					<button
						type="button"
						onClick={onOpen}
						className={`cursor-pointer rounded-mark bg-transparent p-0 text-inherit ${focusRing}`}
					>
						{text}
					</button>
				</ins>
			)}
			{insertOnly ? null : marker}
		</span>
	);
}

export interface SuggestionCardProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** 카드가 곁에 뜰 요소(본문 속 번호 단추나 그 문단). */
	anchor: RefObject<Element | null>;
	/** 지금 제안의 차례(1부터)와 모든 제안 수. */
	index: number;
	total: number;
	onPrevious: () => void;
	onNext: () => void;
	/** 제안이 하는 일(`요약 다듬기`). */
	label: ReactNode;
	onReject: () => void;
	onAccept: () => void;
	/** Monti가 다시 생각하는 중이면 받기가 흐려지고 이어서 부탁할 수 없다. */
	busy?: boolean;
	onFollowUp: (text: string) => void;
	/** 왜 이렇게 고쳤는지 한두 줄. 바뀐 글은 본문에 이미 보여서 카드에는 다시 적지 않는다. */
	children: ReactNode;
}

/**
 * 본문 속 제안 표시를 누르면 곁에 뜨는 제안 창. Monti 창과 같은 틀 바탕에 shadow-float을 쓴다.
 * 머리 줄은 눈 · 하는 일 · ‹ 1 / N ›, 가운데는 고친 까닭, 바닥 줄은 이어서 부탁하기 칸과 버리기 · 받기(오른쪽 아래).
 * Escape나 바깥 클릭으로 닫힌다.
 */
export function SuggestionCard({
	open,
	onOpenChange,
	anchor,
	index,
	total,
	onPrevious,
	onNext,
	label,
	onReject,
	onAccept,
	busy = false,
	onFollowUp,
	children,
}: SuggestionCardProps) {
	const sheet = useSheetOverlay();
	const [draft, setDraft] = useState("");
	const send = () => {
		if (draft.trim() === "" || busy) return;
		onFollowUp(draft.trim());
		setDraft("");
	};
	return (
		<PopoverPrimitive.Root open={sheet?.open ?? open} onOpenChange={(next) => onOpenChange(next)}>
			<PopoverPrimitive.Portal container={sheet?.container}>
				<PopoverPrimitive.Positioner
					anchor={anchor}
					side="bottom"
					align="start"
					sideOffset={10}
					collisionPadding={16}
					className="isolate z-40"
				>
					<PopoverPrimitive.Popup
						data-slot="suggestion-card"
						data-monti-surface="frame"
						initialFocus={false}
						className="data-open:fade-in-0 data-closed:fade-out-0 flex max-h-(--available-height) w-104 flex-col gap-2 rounded-around-3 bg-frame px-3 pt-2 pb-3 font-sans text-ink shadow-float outline-hidden duration-100 data-closed:animate-out data-open:animate-in"
					>
						{/* 눈에 보이는 끝은 승인 상자(ToolApprovalCard)처럼 모두 판 끝에서 12px: 눈은 위 · 왼쪽 12px(머리 줄 28px 안에 20px 눈이라 판 위 여백 8px),
						    글 · 입력칸 · 버튼은 12px, 끝이 가는 › 화살표만 약 15px(머리 줄을 오른쪽으로 9px 내어 버튼 여백 6px + 그림 안 빈 곳 6px). */}
						<header className="-me-2.25 flex h-7 flex-none items-center gap-2">
							<MontiEyes size="sm" />
							<PopoverPrimitive.Title className="m-0 min-w-0 flex-1 truncate font-normal text-ink-soft text-type-label">
								{label}
							</PopoverPrimitive.Title>
							<div className="flex flex-none items-center">
								<Button variant="quiet" size="sm" iconOnly aria-label="이전 제안" onClick={onPrevious}>
									<Icon icon={ChevronLeft} />
								</Button>
								<span className="px-1 text-ink-soft text-type-label tabular-nums">
									{index} / {total}
								</span>
								<Button variant="quiet" size="sm" iconOnly aria-label="다음 제안" onClick={onNext}>
									<Icon icon={ChevronRight} />
								</Button>
							</div>
						</header>
						<div className="min-h-0 flex-1 overflow-y-auto pb-1 text-type-body leading-relaxed">{children}</div>
						<form
							className="flex flex-none items-center gap-1.5"
							onSubmit={(event) => {
								event.preventDefault();
								send();
							}}
						>
							<div
								className={`flex h-8 min-w-0 flex-1 items-center rounded-control border border-transparent bg-block ps-3 pe-0.75 transition-colors ${fieldGroupFocus}`}
							>
								<input
									value={draft}
									onChange={(event) => setDraft(event.target.value)}
									onKeyDown={(event) => {
										// 조합 중(한글 입력기)의 Enter는 글자를 확정할 뿐이라 보내지 않는다.
										if (event.key === "Enter" && (event.nativeEvent.isComposing || event.keyCode === 229)) {
											event.preventDefault();
										}
									}}
									placeholder="이어서 부탁하기"
									aria-label="이어서 부탁하기"
									disabled={busy}
									className="h-full min-w-0 flex-1 bg-transparent text-ink text-type-menu outline-none placeholder:text-ink-soft disabled:cursor-not-allowed"
								/>
								<Button
									type="submit"
									variant="quiet"
									size="xs"
									iconOnly
									aria-label="보내기"
									disabled={busy || draft.trim() === ""}
								>
									<Icon icon={ArrowUp} size="sm" />
								</Button>
							</div>
							<Button variant="quiet" onClick={onReject}>
								버리기
							</Button>
							<Button variant="primary" disabled={busy} onClick={onAccept}>
								받기
							</Button>
						</form>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
