import type { LucideIcon } from "lucide-react";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useUiMessages } from "../lib/i18n.tsx";
import { focusRing } from "../lib/utils.ts";
import { Icon } from "./icon.tsx";

// 칩: 높이 28px, 컨트롤 모서리, 채운 바탕(fill), 끝에 지우기 버튼.

export interface ChipProps {
	children: ReactNode;
	/** 글 앞 아이콘(14px). 무엇을 가리키는 칩인지(글 · 미디어 · 고른 문단) 알린다. */
	icon?: LucideIcon;
	/** 있으면 끝에 지우기 버튼이 선다. */
	onRemove?: () => void;
	removeLabel?: string;
}

/** 값 하나를 담은 칩. 글은 기본으로 줄을 바꿔 감싸고, 폭을 제한한 칸(보내기 칸의 맥락 칩)은 `chip-label`을 말줄임한다. */
export function Chip(inputProps: ChipProps) {
	const uiText = useUiMessages();
	const { children, icon, onRemove, removeLabel = uiText.removeItem } = inputProps;

	return (
		<span
			data-slot="chip"
			className="inline-flex min-h-7 max-w-full items-center rounded-control bg-fill px-label-2.5 text-ink text-type-label"
		>
			{icon ? <Icon icon={icon} size="sm" /> : null}
			<span data-slot="chip-label" className="min-w-0 break-words">
				{children}
			</span>
			{onRemove ? (
				<button
					type="button"
					data-slot="chip-remove"
					aria-label={removeLabel}
					onClick={onRemove}
					className={`state-layer relative -mx-1 inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-mark text-ink-soft after:absolute after:-inset-1.5 hover:text-ink ${focusRing}`}
				>
					<Icon icon={X} size="sm" />
				</button>
			) : null}
		</span>
	);
}
