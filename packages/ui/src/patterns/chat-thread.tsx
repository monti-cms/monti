import { MessageScroller } from "@shadcn/react/message-scroller";
import { ArrowDown, FileText, X } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import { Button, Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { focusRing } from "../lib/utils.ts";

// shadcn/ui(base-nova) message-scroller · message · bubble · marker · attachment를 Monti 토큰으로 옮겼다.
// 스크롤(새 글 따라가기 · 사람이 올려 보면 멈추기 · 맨 아래로 버튼)은 @shadcn/react의 MessageScroller가 맡는다. 손으로 scrollTop을 다루지 않는다.

export interface ChatThreadProps {
	/** 새 글과 흘러드는 답을 따라 내려간다. 사람이 위로 올려 보는 순간 멈춘다. */
	autoScroll?: boolean;
	/** 처음 열었을 때의 자리: 맨 위 · 맨 아래 · 마지막 붙잡이 글(사람의 마지막 질문). */
	defaultScrollPosition?: "start" | "end" | "last-anchor";
	/** 대화 칸의 이름(화면 읽기 프로그램). */
	label?: string;
	/**
	 * 붙잡이 글의 id: 지금 차례를 연 사람의 글 하나. 답이 흘러드는 동안 이 글이 화면에 머문다.
	 * 하나뿐이라, 생각하는 줄이 답으로 바뀌는 것처럼 줄 수가 같은 바뀜에도 지난 질문으로 건너뛰지 않는다.
	 */
	anchorId?: string;
	/**
	 * `true`면 글들이 넓은 칸 가운데의 한 단(글 줄 폭 620px)에 선다(에이전트 페이지). 스크롤 막대는 칸 끝에 남는다.
	 * 기본은 좁은 창처럼 칸을 다 채운다.
	 */
	column?: boolean;
	/** 아래로 멀어졌을 때 뜨는 버튼의 이름. */
	latestLabel?: string;
	/** `ChatItem`들. 칸의 직접 자식은 모두 ChatItem이어야 스크롤이 재고 붙잡을 수 있다. */
	children: ReactNode;
}

/** 대화 칸이 정한 붙잡이 글의 id. */
const AnchorContext = createContext<string | undefined>(undefined);

/**
 * 대화 칸. 좌우 여백 8px과 `ChatItem`의 4px이 더해져 글 · 카드 · 한 일이 모두 칸 끝에서 12px 줄에 선다. 보내기 칸(`FloatingPanel`
 * 바닥의 `px-3`)과 같은 줄이다. 놓인 칸을 다 채우고 제 안에서 스크롤하며, 아래로 멀어지면 `최신 메시지로` 버튼이 뜬다.
 */
export function ChatThread(inputProps: ChatThreadProps) {
	const uiText = useUiMessages();
	const {
		autoScroll = true,
		defaultScrollPosition = "end",
		label = uiText.conversation,
		anchorId,
		column = false,
		latestLabel = uiText.latestMessage,
		children,
	} = inputProps;

	return (
		<AnchorContext.Provider value={anchorId}>
			<MessageScroller.Provider autoScroll={autoScroll} defaultScrollPosition={defaultScrollPosition}>
				<MessageScroller.Root
					data-slot="message-scroller"
					className="group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden"
				>
					<MessageScroller.Viewport
						data-slot="message-scroller-viewport"
						aria-label={label}
						data-column={column || undefined}
						className="size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain outline-none contain-content [scrollbar-width:thin] data-pending-scroll:invisible data-column:[scrollbar-gutter:stable_both-edges]"
					>
						<MessageScroller.Content
							data-slot="message-scroller-content"
							data-column={column || undefined}
							className="flex h-max min-h-full flex-col gap-4 px-2 py-3 data-column:mx-auto data-column:max-w-161"
						>
							{children}
						</MessageScroller.Content>
					</MessageScroller.Viewport>
					<MessageScroller.Button
						data-slot="message-scroller-button"
						direction="end"
						className={`state-layer absolute start-1/2 bottom-4 inline-flex size-8 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border border-line bg-block text-ink outline-none data-[active=false]:pointer-events-none data-[active=false]:translate-y-full data-[active=true]:translate-y-0 data-[active=false]:scale-95 data-[active=true]:scale-100 data-[active=false]:opacity-0 data-[active=true]:opacity-100 motion-safe:transition-[--state-layer,translate,scale,opacity] motion-safe:duration-200 rtl:translate-x-1/2 ${focusRing}`}
					>
						<Icon icon={ArrowDown} />
						<span className="sr-only">{latestLabel}</span>
					</MessageScroller.Button>
				</MessageScroller.Root>
			</MessageScroller.Provider>
		</AnchorContext.Provider>
	);
}

export interface ChatItemProps {
	/** 글마다 하나뿐인 id. 스크롤이 이 글로 건너뛰고 자리를 기억할 때 쓴다. */
	messageId: string;
	children: ReactNode;
}

/**
 * 대화 칸 안의 한 줄(글 · 도구 실행 · 표시). ChatThread의 직접 자식은 모두 이것으로 감싼다.
 * 화면 밖 줄은 그리기를 미루는데(content-visibility) 그러면 줄 상자 밖이 잘리므로, 안의 초점 고리가 다 보이게 4px 여백을 둔다.
 */
export function ChatItem({ messageId, children }: ChatItemProps) {
	const anchor = useContext(AnchorContext);
	return (
		<MessageScroller.Item
			data-slot="message-scroller-item"
			messageId={messageId}
			scrollAnchor={anchor === messageId}
			className="min-w-0 shrink-0 p-1 [contain-intrinsic-size:auto_10rem] [content-visibility:auto]"
		>
			{children}
		</MessageScroller.Item>
	);
}

export interface ChatMessageProps {
	/**
	 * 누구의 글인지(AI SDK 메시지의 `role`을 그대로 넘긴다). `user`는 오른쪽 뒤집힌 판(inverse) 말풍선, `assistant`는 판 없는 글.
	 * ARIA의 `role`과 헷갈리지 않게 AI Elements처럼 `from`이라 부른다.
	 */
	from: "user" | "assistant";
	/** 글 위 칸: AI가 한 일(Trace). 일하는 동안은 펼쳐 두고, 답이 오면 `한 일 N가지` 한 줄로 접혀 답 위에 남는다. */
	before?: ReactNode;
	/** 글 아래 칸: 코드(CodeBlock) · 승인 요청(ToolApprovalCard). */
	after?: ReactNode;
	/** 글. 한 일이나 승인 요청만 있는 차례면 비운다. */
	children?: ReactNode;
}

/**
 * 대화 글 한 편. 얼굴 · 이름 없이 선다. 사람의 글은 뒤집힌 판(inverse) 말풍선으로 오른쪽에,
 * AI의 답은 판 없이 창 바탕에 글로만 서고, 위에 한 일이, 아래에 코드 · 승인 요청이 선다.
 * 대화 속 판은 승인 요청만 쓴다: 판이 보이면 내가 정할 것이 있다는 뜻이다.
 */
export function ChatMessage({ from, before, after, children }: ChatMessageProps) {
	const align = from === "user" ? "end" : "start";
	return (
		<div
			data-slot="message"
			data-align={align}
			data-from={from}
			className="group/message flex w-full min-w-0 flex-col gap-2.5 text-ink text-type-body data-[align=end]:items-end"
		>
			{before ? (
				<div data-slot="message-before" className="flex w-full min-w-0 flex-col">
					{before}
				</div>
			) : null}
			{children ? (
				<div
					data-slot="bubble"
					data-align={align}
					data-monti-inverse={from === "user" ? "" : undefined}
					className={`wrap-break-word flex min-w-0 flex-col gap-3 leading-relaxed ${BUBBLE[from]}`}
				>
					{children}
				</div>
			) : null}
			{after ? (
				<div data-slot="message-after" className="flex w-full min-w-0 flex-col gap-2.5">
					{after}
				</div>
			) : null}
		</div>
	);
}

export interface ChatQueuedProps {
	/** 보낸 글. */
	children: ReactNode;
	/** 있으면 `대기 중` 옆에 보내지 않기 버튼이 선다. */
	onCancel?: () => void;
	label?: string;
	cancelLabel?: string;
}

/**
 * AI가 일하는 동안 보낸 글. 사람의 말풍선 그대로 대화 끝에 서고, 아래에 `대기 중`이 붙는다.
 * AI가 지금 하는 일을 끝내고 읽으면 보통 글(ChatMessage)로 바뀐다.
 */
export function ChatQueued(inputProps: ChatQueuedProps) {
	const uiText = useUiMessages();
	const { children, onCancel, label = uiText.queued, cancelLabel = uiText.cancelSend } = inputProps;

	return (
		<div data-slot="message-queued" className="flex w-full min-w-0 flex-col items-end gap-1 text-ink text-type-body">
			<div
				data-slot="bubble"
				data-align="end"
				data-monti-inverse=""
				className={`wrap-break-word flex min-w-0 flex-col gap-3 leading-relaxed ${BUBBLE.user}`}
			>
				{children}
			</div>
			<div className="flex items-center gap-1 text-ink-soft text-type-caption">
				{label}
				{onCancel ? (
					<Button variant="quiet" size="xs" iconOnly aria-label={cancelLabel} onClick={onCancel}>
						<Icon icon={X} size="sm" />
					</Button>
				) : null}
			</div>
		</div>
	);
}

/** 사람의 글만 말풍선이다. AI의 답은 판 없이, 승인 요청 · 한 일과 같은 세로줄에 선다. */
const BUBBLE = {
	user: "w-fit max-w-[80%] overflow-hidden rounded-block bg-block px-3.5 py-2",
	assistant: "w-full",
} as const;

const MARKER = {
	default: "",
	separator:
		"before:mr-1 before:h-px before:min-w-0 before:flex-1 before:bg-line-soft after:ml-1 after:h-px after:min-w-0 after:flex-1 after:bg-line-soft",
	border: "border-line-soft border-b pb-2",
} as const;

export interface ChatMarkerProps {
	/** `separator`는 양옆에 가는 줄을 두른 가운데 글(`오늘`), `border`는 아래 줄을 그은 줄, `default`는 그냥 한 줄. */
	variant?: keyof typeof MARKER;
	icon?: ReactNode;
	children: ReactNode;
}

/** 대화 사이의 알림 줄과 나눔 줄(`오늘` · `새 대화를 시작했어요`). AI가 한 일은 이것이 아니라 Trace로 보인다. */
export function ChatMarker({ variant = "default", icon, children }: ChatMarkerProps) {
	return (
		<div
			data-slot="marker"
			data-variant={variant}
			className={`group/marker relative flex min-h-4 w-full items-center gap-2 text-left text-ink-soft text-type-label [&_svg:not([class*='size-'])]:size-4 ${MARKER[variant]}`}
		>
			{icon ? (
				<span data-slot="marker-icon" aria-hidden="true" className="size-4 shrink-0">
					{icon}
				</span>
			) : null}
			<span
				data-slot="marker-content"
				className="wrap-break-word min-w-0 group-data-[variant=separator]/marker:flex-none group-data-[variant=separator]/marker:text-center"
			>
				{children}
			</span>
		</div>
	);
}

export type ChatAttachmentState = "idle" | "uploading" | "processing" | "error" | "done";

export interface ChatAttachmentProps {
	/** 파일 이름. */
	title: string;
	/** 종류 · 크기, 또는 실패한 까닭. */
	description?: string;
	/** `uploading` · `processing`이면 이름이 숨 쉬듯 깜빡이고, `error`면 붉게, `idle`(아직 올리지 않음)이면 테두리가 점선이다. */
	state?: ChatAttachmentState;
	/** 앞 칸 아이콘. 없으면 문서 아이콘. */
	icon?: ReactNode;
	/** 있으면 끝에 빼기 버튼이 선다. */
	onRemove?: () => void;
	removeLabel?: string;
}

/** 대화에 붙인 파일 한 장. 올리는 상태를 `state`로 그대로 보이며, 따로 돌아가는 표시를 두지 않는다. */
export function ChatAttachment(inputProps: ChatAttachmentProps) {
	const uiText = useUiMessages();
	const { title, description, state = "done", icon, onRemove, removeLabel = uiText.remove } = inputProps;

	const busy = state === "uploading" || state === "processing";
	return (
		<div
			data-slot="attachment"
			data-state={state}
			aria-busy={busy || undefined}
			className="group/attachment relative flex w-fit min-w-40 max-w-full shrink-0 items-center gap-2 rounded-around-1.5 border border-line bg-block p-1.5 pe-2.5 text-ink text-type-control transition-colors data-[state=error]:border-danger-line data-[state=idle]:border-dashed data-[state=error]:bg-danger-soft"
		>
			<div
				data-slot="attachment-media"
				className="relative flex aspect-square w-8 shrink-0 items-center justify-center overflow-hidden rounded-control bg-fill text-ink group-data-[state=error]/attachment:bg-block group-data-[state=error]/attachment:text-danger [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none"
			>
				{icon ?? <Icon icon={FileText} />}
			</div>
			<div data-slot="attachment-content" className="min-w-0 max-w-full flex-1 leading-tight">
				<span
					data-slot="attachment-title"
					className="block min-w-0 max-w-full truncate font-medium motion-safe:group-data-[state=processing]/attachment:animate-pulse motion-safe:group-data-[state=uploading]/attachment:animate-pulse"
				>
					{title}
				</span>
				{description ? (
					<span
						data-slot="attachment-description"
						className="mt-0.5 block min-w-0 max-w-full truncate text-ink-soft text-type-caption group-data-[state=error]/attachment:text-danger"
					>
						{description}
					</span>
				) : null}
			</div>
			{onRemove ? (
				<div data-slot="attachment-actions" className="relative z-20 flex shrink-0 items-center">
					<Button variant="quiet" size="xs" iconOnly aria-label={`${title} ${removeLabel}`} onClick={onRemove}>
						<Icon icon={X} size="sm" />
					</Button>
				</div>
			) : null}
		</div>
	);
}
