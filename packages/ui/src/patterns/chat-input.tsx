import { ArrowUp } from "lucide-react";
import { type FormEvent, type KeyboardEvent, type ReactNode, useState } from "react";
import { Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { isComposingKey } from "../lib/keyboard.ts";
import { useRaisedSurface } from "../lib/surface.tsx";

// shadcn/ui(base-nova) input-group으로 지은 보내기 칸(AI Elements의 Prompt Input). 바깥 묶음 하나가 채운 면과 초점 고리를 맡고,
// 안의 글 칸과 보내기 버튼은 고리를 따로 그리지 않아 고리가 겹치지 않는다(InputGroup과 같은 방식).
// 면은 놓인 바탕과 한 단계 다르다: 틀 바탕(Monti 창)에서는 흰 판, 흰 판(에이전트 페이지)에서는 채운 면이다.
// 도구 칸(toolbar)에 놓인 버튼은 제 고리를 그리므로, 바깥 고리는 글 칸이나 보내기 버튼에 초점이 있을 때만 선다.

/** 바깥 고리가 서는 때: 글 칸이나 보내기 · 멈추기 버튼에 키보드 초점이 있을 때. */
const GROUP_RING =
	"has-[:is([data-slot=input-group-control],[data-slot=input-group-button]):focus-visible]:border-focus has-[:is([data-slot=input-group-control],[data-slot=input-group-button]):focus-visible]:ring-3 has-[:is([data-slot=input-group-control],[data-slot=input-group-button]):focus-visible]:ring-focus/16 dark:has-[:is([data-slot=input-group-control],[data-slot=input-group-button]):focus-visible]:ring-focus/24";

/** 칸 안의 둥근 버튼. 고리 대신 바탕으로 초점을 알린다. */
const GROUP_BUTTON =
	"inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-control state-layer outline-none disabled:pointer-events-none disabled:opacity-40";

export interface ChatInputProps {
	/** 바깥에서 글을 쥘 때. 없으면 칸이 스스로 쥐고, 보낸 뒤 비운다. */
	value?: string;
	defaultValue?: string;
	onValueChange?: (value: string) => void;
	/** 보낼 때(Enter 또는 보내기 버튼). 빈 글은 보내지 않는다. */
	onSubmit: (text: string) => void;
	/** 답이 흘러드는 중이면 보내기 버튼 자리에 멈추기 버튼이 선다. */
	streaming?: boolean;
	/** 답이 흘러드는 중에도 다음 메시지를 대기열로 보낼 수 있게 한다. */
	allowQueue?: boolean;
	/** 멈추기 버튼을 눌렀을 때. */
	onStop?: () => void;
	placeholder?: string;
	/** 글 칸의 이름(화면 읽기 프로그램). */
	label?: string;
	/** 글 칸 위에 서는 붙인 파일들(`ChatAttachment`). */
	attachments?: ReactNode;
	/** 아래 줄 왼쪽 칸: 글 붙이기 같은 버튼. */
	toolbar?: ReactNode;
	/** 보내기 버튼 바로 왼쪽: 모델 고르기 칩. */
	model?: ReactNode;
	/**
	 * 붙인 것의 칩(`<Chip icon={FileText} onRemove>`): 열린 글은 저절로 붙고, `+`(ChatPicker)로 더 붙인다.
	 * 글 칸 위에 가로로 늘어서고 넘치면 다음 줄로 내려간다. 칩 하나는 144px에서 말줄임한다.
	 */
	context?: ReactNode;
	disabled?: boolean;
	/** 글은 계속 쓸 수 있지만 지금은 보낼 수 없을 때(앞선 요청을 준비하거나 확인하는 짧은 동안). 초점과 쓰던 글이 그대로 남는다. */
	submitDisabled?: boolean;
	submitLabel?: string;
	stopLabel?: string;
}

/**
 * AI에게 보내는 칸. 글 칸은 내용만큼 자라고(넘치면 제 안에서 스크롤), Enter로 보내고 Shift+Enter로 줄을 바꾼다.
 * 한글처럼 조합 중인 글자의 Enter는 조합을 끝내는 것이라 보내지 않는다.
 */
export function ChatInput(inputProps: ChatInputProps) {
	const uiText = useUiMessages();
	const {
		value,
		defaultValue = "",
		onValueChange,
		onSubmit,
		streaming = false,
		allowQueue = false,
		onStop,
		placeholder = uiText.ask,
		label = uiText.message,
		attachments,
		toolbar,
		model,
		context,
		disabled = false,
		submitDisabled = false,
		submitLabel = uiText.send,
		stopLabel = uiText.stop,
	} = inputProps;

	const { face, inner } = useRaisedSurface();
	const [own, setOwn] = useState(defaultValue);
	const controlled = value !== undefined;
	const text = controlled ? value : own;
	const empty = text.trim() === "";

	const change = (next: string) => {
		if (!controlled) setOwn(next);
		onValueChange?.(next);
	};

	const submit = () => {
		if (empty || disabled || submitDisabled || (streaming && !allowQueue)) return;
		onSubmit(text);
		if (!controlled) setOwn("");
	};

	const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.key !== "Enter" || event.shiftKey) return;
		// 조합 중(한글 · 일본어 입력기)의 Enter는 글자를 확정할 뿐이다.
		if (isComposingKey(event)) return;
		event.preventDefault();
		submit();
	};

	const onFormSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		submit();
	};

	return (
		<form data-slot="chat-input" onSubmit={onFormSubmit} className="w-full">
			<div
				data-slot="input-group"
				data-disabled={disabled || undefined}
				className={`group/input-group relative w-full min-w-0 rounded-around-2.5 border border-transparent ${face} transition-colors data-disabled:opacity-40 ${GROUP_RING}`}
			>
				<div data-monti-surface={inner} className="flex min-w-0 flex-col">
					{attachments ? (
						<div
							data-slot="chat-input-attachments"
							className="flex min-w-0 gap-2 overflow-x-auto px-2.5 pt-2.5 [scrollbar-width:none] *:flex-none"
						>
							{attachments}
						</div>
					) : null}
					{context ? (
						<div
							data-slot="chat-input-context"
							className="flex min-w-0 flex-wrap items-center gap-1.5 px-2.5 pt-2.5 text-ink-soft text-type-caption *:max-w-36 **:data-[slot=chip-label]:truncate"
						>
							{context}
						</div>
					) : null}
					<textarea
						data-slot="input-group-control"
						aria-label={label}
						placeholder={placeholder}
						value={text}
						disabled={disabled}
						rows={1}
						onChange={(event) => change(event.target.value)}
						onKeyDown={onKeyDown}
						className="field-sizing-content max-h-48 min-h-11 w-full min-w-0 resize-none bg-transparent px-3.5 pt-3 pb-1 text-ink text-type-body outline-none placeholder:font-normal placeholder:text-ink-soft disabled:cursor-not-allowed"
					/>
					<div
						data-slot="input-group-addon"
						data-align="block-end"
						className="flex w-full items-center gap-2 px-2.5 pt-0.5 pb-2.5"
					>
						<div data-slot="chat-input-toolbar" className="flex min-w-0 flex-1 items-center gap-1">
							{toolbar}
						</div>
						{model}
						{streaming ? (
							<div className="flex items-center gap-1.5">
								{allowQueue && !empty && !disabled ? (
									<button
										type="submit"
										data-slot="input-group-button"
										aria-label={submitLabel}
										className={`${GROUP_BUTTON} bg-primary text-on-primary`}
									>
										<Icon icon={ArrowUp} />
									</button>
								) : null}
								<button
									type="button"
									data-slot="input-group-button"
									aria-label={stopLabel}
									onClick={onStop}
									className={`${GROUP_BUTTON} bg-ink text-block`}
								>
									{/* 정지 표시: 24px 칸 가운데 12px 네모(시안 10px에서 소유자가 조금 키움). lucide Square는 같은 칸에 18px를 그려 너무 크다. */}
									<svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
										<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
									</svg>
								</button>
							</div>
						) : (
							<button
								type="submit"
								data-slot="input-group-button"
								aria-label={submitLabel}
								disabled={empty || disabled || submitDisabled}
								className={`${GROUP_BUTTON} bg-primary text-on-primary`}
							>
								<Icon icon={ArrowUp} />
							</button>
						)}
					</div>
				</div>
			</div>
		</form>
	);
}
