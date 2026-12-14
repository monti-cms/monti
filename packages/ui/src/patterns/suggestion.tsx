import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { ArrowRight, ArrowUp, ChevronDown, ChevronUp, User } from "lucide-react";
import { type ReactNode, type RefObject, useState } from "react";
import { Button, Icon, MontiEyes } from "../foundation.ts";
import { fieldGroupFocus, focusRing } from "../lib/utils.ts";

// AI 제안의 부품들. 본문 속 표시(SuggestedText), 표시를 누르면 뜨는 제안 카드(SuggestionCard),
// 대화 속 제안 줄(ChatProposal), 입력칸 위의 제안 상자(FieldSuggestion).

export interface SuggestedTextProps {
	/** 제안 번호. 본문과 대화 · 카드가 같은 번호로 서로를 가리킨다. */
	number: number;
	/** 지울 글. 있으면 취소선으로 선다(문장 바꾸기). */
	before?: ReactNode;
	/** 넣거나 고칠 글. 있으면 밑줄로 선다. 둘 다 없으면 번호만 넣을 자리에 선다(문장 넣기). */
	text?: ReactNode;
	/** 카드가 이 제안을 보고 있으면 밑줄 글에 옅은 바탕이 깔린다. */
	active?: boolean;
	onOpen: () => void;
	/** 번호 단추. 카드가 이 단추 곁에 뜬다. */
	ref?: RefObject<HTMLButtonElement | null>;
}

/**
 * 본문 속 AI 제안 표시. 지울 글은 흐린 취소선, 넣을 글은 ai-text 밑줄, 끝에 ai-text 번호가 붙는다.
 * 넣을 글이 없으면(문장 넣기) 번호가 넣을 자리 앞에 선다. 번호를 누르면(또는 밑줄 글을 누르면) 제안 카드가 열린다.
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
				<ins className="in-data-active:bg-selected text-ink no-underline">
					<button
						type="button"
						onClick={onOpen}
						className={`cursor-pointer rounded-mark bg-transparent p-0 text-inherit underline decoration-ai-text underline-offset-4 ${focusRing}`}
					>
						{text}
					</button>
				</ins>
			)}
			{insertOnly ? null : marker}
		</span>
	);
}

export interface SuggestionDiffProps {
	/** 지울 글. 없으면 새 글 한 줄만 선다(넣을 글, 이어서 요청한 뒤의 새 글). */
	before?: ReactNode;
	after: ReactNode;
	/** 새 글 한 줄만 설 때 앞의 이름. 기본은 `바뀐 뒤`. */
	afterLabel?: string;
}

/** 카드 속 바꾸기 전 · 후 상자. 채운 면 위에 `전`(취소선) · `후` 줄이 선다. */
export function SuggestionDiff({ before, after, afterLabel = "바뀐 뒤" }: SuggestionDiffProps) {
	return (
		<dl
			data-slot="suggestion-diff"
			className="m-0 grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-2 rounded-control bg-fill px-4 py-3 text-type-body"
		>
			{before === undefined ? null : (
				<>
					<dt className="text-ink-soft text-type-caption">전</dt>
					<dd className="m-0 text-ink-soft line-through">{before}</dd>
				</>
			)}
			<dt className="text-ink-soft text-type-caption">{before === undefined ? afterLabel : "후"}</dt>
			<dd className="m-0">{after}</dd>
		</dl>
	);
}

export interface SuggestionMessageProps {
	from: "monti" | "me";
	/** `방금` · `1분 전`. */
	time?: ReactNode;
	children: ReactNode;
}

/** 카드 속 대화 한 마디. 얼굴 · 이름 · 시각 줄 아래에 말이 선다. */
export function SuggestionMessage({ from, time, children }: SuggestionMessageProps) {
	return (
		<article data-slot="suggestion-message" className="grid grid-cols-[1.5rem_1fr] items-center gap-x-3 gap-y-1.5">
			{from === "monti" ? (
				<MontiEyes size="sm" />
			) : (
				<span className="flex size-6 items-center justify-center rounded-full bg-fill text-ink-soft">
					<Icon icon={User} size="sm" />
				</span>
			)}
			<header className="flex items-baseline gap-2">
				<span className="font-semibold text-type-body">{from === "monti" ? "monti" : "나"}</span>
				{time ? <span className="text-ink-soft text-type-caption">{time}</span> : null}
			</header>
			<div className="col-start-2 flex min-w-0 flex-col gap-2 text-type-body">{children}</div>
		</article>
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
	number: number;
	/** 제안의 짧은 이름(`더 짧게`). */
	label: ReactNode;
	onReject: () => void;
	onAccept: () => void;
	/** Monti가 다시 생각하는 중이면 받기가 흐려지고 이어서 요청을 보낼 수 없다. */
	busy?: boolean;
	onFollowUp: (text: string) => void;
	/** 카드 속 대화(`SuggestionMessage`). */
	children: ReactNode;
}

/**
 * 본문 속 제안 표시를 누르면 곁에 뜨는 제안 창(틀 바탕 · shadow-float, 모서리는 안쪽 버튼 + 여백 2.5). 머리 줄에서 제안 사이를 오가고 버리거나 받는다.
 * 본문에는 제안마다 이어서 요청한 대화가 쌓이고, 바닥 칸에서 더 요청한다. Escape나 바깥 클릭으로 닫힌다.
 */
export function SuggestionCard({
	open,
	onOpenChange,
	anchor,
	index,
	total,
	onPrevious,
	onNext,
	number,
	label,
	onReject,
	onAccept,
	busy = false,
	onFollowUp,
	children,
}: SuggestionCardProps) {
	const [draft, setDraft] = useState("");
	const canSend = draft.trim() !== "" && !busy;
	const send = () => {
		if (!canSend) return;
		onFollowUp(draft.trim());
		setDraft("");
	};
	return (
		<PopoverPrimitive.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
			<PopoverPrimitive.Portal>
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
						className="data-open:fade-in-0 data-closed:fade-out-0 flex max-h-(--available-height) w-104 flex-col overflow-hidden rounded-around-2.5 bg-frame font-sans text-ink shadow-float outline-hidden duration-100 data-closed:animate-out data-open:animate-in"
					>
						<header className="flex flex-none items-center gap-2 border-line-soft border-b p-2.5">
							<div className="flex items-center rounded-control bg-fill">
								<Button variant="quiet" size="sm" iconOnly aria-label="이전 제안" onClick={onPrevious}>
									<Icon icon={ChevronUp} />
								</Button>
								<span className="px-1 text-ink-soft text-type-menu tabular-nums">
									{index} / {total}
								</span>
								<Button variant="quiet" size="sm" iconOnly aria-label="다음 제안" onClick={onNext}>
									<Icon icon={ChevronDown} />
								</Button>
							</div>
							<PopoverPrimitive.Title className="m-0 ms-2 min-w-0 truncate font-semibold text-type-body">
								<span className="font-normal text-ink-soft">{number} · </span>
								{label}
							</PopoverPrimitive.Title>
							<div className="ms-auto flex flex-none items-center gap-1">
								<Button variant="quiet" size="sm" onClick={onReject}>
									버리기
								</Button>
								<Button variant="primary" size="sm" disabled={busy} onClick={onAccept}>
									받기
								</Button>
							</div>
						</header>
						<div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">{children}</div>
						<form
							className="flex-none border-line-soft border-t p-2.5"
							onSubmit={(event) => {
								event.preventDefault();
								send();
							}}
						>
							<div
								className={`flex h-9 items-center rounded-control border border-transparent bg-block ps-3.5 pe-1 transition-colors ${fieldGroupFocus}`}
							>
								<input
									value={draft}
									onChange={(event) => setDraft(event.target.value)}
									onKeyDown={(event) => {
										if (event.key === "Enter" && (event.nativeEvent.isComposing || event.keyCode === 229)) {
											event.preventDefault();
										}
									}}
									placeholder="이어서 요청"
									aria-label="이어서 요청"
									disabled={busy}
									className="h-full min-w-0 flex-1 bg-transparent text-ink text-type-body outline-none placeholder:text-ink-soft"
								/>
								<button
									type="submit"
									aria-label="보내기"
									disabled={!canSend}
									className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-control text-ink-soft hover:bg-hover disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
								>
									<Icon icon={ArrowUp} />
								</button>
							</div>
						</form>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}

export interface ChatProposalProps {
	number: number;
	label: ReactNode;
	/** 아래 줄: `본문에 표시했어요` · `받았어요` · `버렸어요`. */
	description: ReactNode;
	/** 받았거나 버린 제안은 흐리게 선다. */
	settled?: boolean;
	onOpen: () => void;
}

/** 대화 속 제안 한 줄. 누르면 본문의 그 자리로 가서 제안 카드를 연다. */
export function ChatProposal({ number, label, description, settled = false, onOpen }: ChatProposalProps) {
	return (
		<button
			type="button"
			data-slot="chat-proposal"
			data-settled={settled || undefined}
			onClick={onOpen}
			className={`group/proposal flex w-full cursor-pointer items-center gap-3 rounded-around-2.5/5 bg-block px-4 py-2.5 text-start transition-colors hover:bg-hover data-settled:bg-transparent data-settled:text-ink-soft ${focusRing}`}
		>
			<span
				aria-hidden="true"
				className="inline-flex size-5 flex-none items-center justify-center rounded-full bg-selected font-semibold text-ink text-type-caption tabular-nums group-data-settled/proposal:opacity-45"
			>
				{number}
			</span>
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="truncate font-medium text-type-menu">{label}</span>
				<span className="truncate text-ink-soft text-type-caption group-data-settled/proposal:text-ink-soft">
					{description}
				</span>
			</span>
			<span className="flex-none text-ink-soft group-data-settled/proposal:opacity-45">
				<Icon icon={ArrowRight} />
			</span>
		</button>
	);
}

export interface FieldSuggestionProps {
	/** 제안한 값. */
	children: ReactNode;
	onReject: () => void;
	onAccept: () => void;
}

/** 입력칸 자리에 선 AI 제안 상자(글 설정의 요약 등). 받으면 값이 칸에 들어가고 상자는 칸으로 돌아간다. */
export function FieldSuggestion({ children, onReject, onAccept }: FieldSuggestionProps) {
	return (
		<div data-slot="field-suggestion" className="flex flex-col gap-1.5 rounded-around-2 bg-fill px-4 pt-2 pb-3.5">
			<div className="flex items-center gap-1.5">
				<span className="font-semibold text-ai-text text-type-menu">제안</span>
				<div className="ms-auto flex items-center">
					<Button variant="quiet" size="xs" onClick={onReject}>
						버리기
					</Button>
					<Button variant="quiet" size="xs" onClick={onAccept}>
						받기
					</Button>
				</div>
			</div>
			<p className="m-0 text-type-body">{children}</p>
		</div>
	);
}
