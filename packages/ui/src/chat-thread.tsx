import { Button, Icon } from "@monti-cms/shared-ui";
import { MessageScroller } from "@shadcn/react/message-scroller";
import { ArrowDown, FileText, X } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "./lib/focus-ring.ts";

// shadcn/ui(base-nova) message-scroller · message · bubble · marker · attachment를 Monti 토큰으로 옮겼다.
// 스크롤(새 글 따라가기 · 사람이 올려 보면 멈추기 · 맨 아래로 버튼)은 @shadcn/react의 MessageScroller가 맡는다. 손으로 scrollTop을 다루지 않는다.

export interface ChatThreadProps {
	/** 새 글과 흘러드는 답을 따라 내려간다. 사람이 위로 올려 보는 순간 멈춘다. */
	autoScroll?: boolean;
	/** 처음 열었을 때의 자리: 맨 위 · 맨 아래 · 마지막 붙잡이 글(사람의 마지막 질문). */
	defaultScrollPosition?: "start" | "end" | "last-anchor";
	/** 대화 칸의 이름(화면 읽기 프로그램). */
	label?: string;
	/** `ChatItem`들. 칸의 직접 자식은 모두 ChatItem이어야 스크롤이 재고 붙잡을 수 있다. */
	children: ReactNode;
}

/** 대화 칸. 놓인 칸을 다 채우고 제 안에서 스크롤하며, 아래로 멀어지면 `최신 메시지로` 버튼이 뜬다. */
export function ChatThread({
	autoScroll = true,
	defaultScrollPosition = "end",
	label = "대화",
	children,
}: ChatThreadProps) {
	return (
		<MessageScroller.Provider autoScroll={autoScroll} defaultScrollPosition={defaultScrollPosition}>
			<MessageScroller.Root
				data-slot="message-scroller"
				className="group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden"
			>
				<MessageScroller.Viewport
					data-slot="message-scroller-viewport"
					aria-label={label}
					className="size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain outline-none contain-content [scrollbar-gutter:stable] [scrollbar-width:thin] data-pending-scroll:invisible"
				>
					<MessageScroller.Content
						data-slot="message-scroller-content"
						className="flex h-max min-h-full flex-col gap-4 p-3"
					>
						{children}
					</MessageScroller.Content>
				</MessageScroller.Viewport>
				<MessageScroller.Button
					data-slot="message-scroller-button"
					direction="end"
					className={`absolute start-1/2 bottom-4 inline-flex size-8 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border border-border bg-surface-1 text-ink shadow-1 outline-none transition-[translate,scale,opacity] duration-200 hover:bg-hover data-[active=false]:pointer-events-none data-[active=false]:translate-y-full data-[active=true]:translate-y-0 data-[active=false]:scale-95 data-[active=true]:scale-100 data-[active=false]:opacity-0 data-[active=true]:opacity-100 rtl:translate-x-1/2 ${focusRing}`}
				>
					<Icon icon={ArrowDown} />
					<span className="sr-only">최신 메시지로</span>
				</MessageScroller.Button>
			</MessageScroller.Root>
		</MessageScroller.Provider>
	);
}

export interface ChatItemProps {
	/** 글마다 하나뿐인 id. 스크롤이 이 글로 건너뛰고 자리를 기억할 때 쓴다. */
	messageId: string;
	/** 붙잡이 글: 대화 한 차례를 연 사람의 글에 켠다. 답이 흘러드는 동안 이 글이 화면에 머문다. */
	scrollAnchor?: boolean;
	children: ReactNode;
}

/**
 * 대화 칸 안의 한 줄(글 · 도구 실행 · 표시). ChatThread의 직접 자식은 모두 이것으로 감싼다.
 * 화면 밖 줄은 그리기를 미루는데(content-visibility) 그러면 줄 상자 밖이 잘리므로, 안의 초점 고리가 다 보이게 4px 여백을 둔다.
 */
export function ChatItem({ messageId, scrollAnchor = false, children }: ChatItemProps) {
	return (
		<MessageScroller.Item
			data-slot="message-scroller-item"
			messageId={messageId}
			scrollAnchor={scrollAnchor}
			className="min-w-0 shrink-0 p-1 [contain-intrinsic-size:auto_10rem] [content-visibility:auto]"
		>
			{children}
		</MessageScroller.Item>
	);
}

export interface ChatMessageProps {
	/**
	 * 누구의 글인지(AI SDK 메시지의 `role`을 그대로 넘긴다). `user`는 오른쪽 다홍 말풍선, `assistant`는 왼쪽에 바탕 없이 선다.
	 * ARIA의 `role`과 헷갈리지 않게 AI Elements처럼 `from`이라 부른다.
	 */
	from: "user" | "assistant";
	/** 글 앞 얼굴(`<MontiEyes size="sm" />`). */
	avatar?: ReactNode;
	/** 글 위 작은 줄(보낸 이 · 모델 이름). */
	header?: ReactNode;
	/** 글 아래 작은 줄(시각 · 복사 같은 버튼). */
	footer?: ReactNode;
	children: ReactNode;
}

/**
 * 대화 글 한 편. 사람의 글은 Monti의 다홍(primary) 말풍선으로 오른쪽에, AI의 답은 패널 면 위에 바탕 없이 왼쪽에 선다.
 * 답 안에는 글과 함께 Trace(한 일) · CodeBlock(코드) · ToolApprovalCard(승인 요청)를 둘 수 있다.
 */
export function ChatMessage({ from, avatar, header, footer, children }: ChatMessageProps) {
	const align = from === "user" ? "end" : "start";
	const variant = from === "user" ? "default" : "ghost";
	return (
		<div
			data-slot="message"
			data-align={align}
			data-from={from}
			className="group/message relative flex w-full min-w-0 gap-2 text-ink text-type-body data-[align=end]:flex-row-reverse"
		>
			{avatar ? (
				<div data-slot="message-avatar" className="flex w-fit shrink-0 items-start justify-center self-start pt-0.5">
					{avatar}
				</div>
			) : null}
			<div
				data-slot="message-content"
				className="wrap-break-word flex w-full min-w-0 flex-col gap-2.5 group-data-[align=end]/message:*:data-slot:self-end"
			>
				{header ? (
					<div
						data-slot="message-header"
						className="flex min-w-0 max-w-full items-center font-medium text-label text-type-caption"
					>
						{header}
					</div>
				) : null}
				<div
					data-slot="bubble"
					data-variant={variant}
					data-align={align}
					className="group/bubble relative flex w-fit min-w-0 max-w-[80%] flex-col gap-1 data-[variant=ghost]:w-full data-[variant=ghost]:max-w-full data-[align=end]:self-end"
				>
					<div
						data-slot="bubble-content"
						className="wrap-break-word flex w-fit min-w-0 max-w-full flex-col gap-3 leading-relaxed group-data-[variant=ghost]/bubble:w-full group-data-[variant=default]/bubble:self-end group-data-[variant=default]/bubble:overflow-hidden group-data-[variant=default]/bubble:rounded-2xl group-data-[variant=default]/bubble:rounded-br-sm group-data-[variant=default]/bubble:bg-primary group-data-[variant=default]/bubble:px-3 group-data-[variant=default]/bubble:py-2 group-data-[variant=default]/bubble:text-on-primary"
					>
						{children}
					</div>
				</div>
				{footer ? (
					<div
						data-slot="message-footer"
						className="flex min-w-0 max-w-full items-center gap-1 text-muted text-type-caption group-data-[align=end]/message:justify-end"
					>
						{footer}
					</div>
				) : null}
			</div>
		</div>
	);
}

const MARKER = {
	default: "",
	separator:
		"before:mr-1 before:h-px before:min-w-0 before:flex-1 before:bg-divider after:ml-1 after:h-px after:min-w-0 after:flex-1 after:bg-divider",
	border: "border-divider border-b pb-2",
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
			className={`group/marker relative flex min-h-4 w-full items-center gap-2 text-left text-label text-type-label [&_svg:not([class*='size-'])]:size-4 ${MARKER[variant]}`}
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
export function ChatAttachment({
	title,
	description,
	state = "done",
	icon,
	onRemove,
	removeLabel = "빼기",
}: ChatAttachmentProps) {
	const busy = state === "uploading" || state === "processing";
	return (
		<div
			data-slot="attachment"
			data-state={state}
			aria-busy={busy || undefined}
			className="group/attachment relative flex w-fit min-w-40 max-w-full shrink-0 items-center gap-2 rounded-xl border border-border bg-surface-1 p-1.5 pe-2 text-ink text-type-control transition-colors data-[state=error]:border-error/30 data-[state=idle]:border-dashed"
		>
			<div
				data-slot="attachment-media"
				className="relative flex aspect-square w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-chip text-ink group-data-[state=error]/attachment:bg-error/10 group-data-[state=error]/attachment:text-error [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none"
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
						className="mt-0.5 block min-w-0 max-w-full truncate text-label text-type-caption group-data-[state=error]/attachment:text-error"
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
