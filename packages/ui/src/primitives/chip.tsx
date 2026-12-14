import type { LucideIcon } from "lucide-react";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "../lib/utils.ts";
import { Icon } from "./icon.tsx";

// 브랜드 시안(components-brand.html) 칩: 높이 28px, r8, 카드 바탕 위 1px 테두리, 끝에 지우기 버튼.

export interface ChipProps {
	children: ReactNode;
	/** 글 앞 아이콘(16px). 무엇을 가리키는 칩인지(글 · 미디어 · 고른 문단) 알린다. */
	icon?: LucideIcon;
	/** AI가 채운 값이면 글자가 AI 색이 된다. */
	ai?: boolean;
	/** 있으면 끝에 지우기 버튼이 선다. */
	onRemove?: () => void;
	removeLabel?: string;
}

/** 값 하나를 담은 칩. 글은 기본으로 줄을 바꿔 감싸고, 폭을 제한한 칸(보내기 칸의 맥락 칩)은 `chip-label`을 말줄임한다. */
export function Chip({ children, icon, ai, onRemove, removeLabel = "지우기" }: ChipProps) {
	return (
		<span
			data-slot="chip"
			data-ai={ai || undefined}
			className="inline-flex min-h-7 max-w-full items-center gap-1 rounded-control bg-fill ps-2.5 pe-1.5 text-ink text-type-label data-ai:text-ai-text"
		>
			{icon ? (
				<span aria-hidden="true" className="me-0.5 flex shrink-0">
					<Icon icon={icon} size="sm" />
				</span>
			) : null}
			<span data-slot="chip-label" className="min-w-0 break-words">
				{children}
			</span>
			{onRemove ? (
				<button
					type="button"
					data-slot="chip-remove"
					aria-label={removeLabel}
					onClick={onRemove}
					className={`relative inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-mark text-ink-soft after:absolute after:-inset-1.5 hover:bg-fill-hover hover:text-ink ${focusRing}`}
				>
					<Icon icon={X} size="sm" />
				</button>
			) : null}
		</span>
	);
}
