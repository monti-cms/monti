import type { ComponentProps, ReactNode } from "react";
import { focusRing } from "../lib/utils.ts";

// 떠 있는 창(상태 줄 팝업 등) 안의 고를 수 있는 줄 목록. 줄을 누르면 부르는 쪽이 대상으로 옮겨 가고, 창은 그대로 남는다.

export interface PopupListProps {
	/** 목록의 접근성 이름. */
	label: string;
	children: ReactNode;
}

/** 줄 목록. 창 본문의 안쪽 여백까지 줄의 채움이 닿도록 좌우로 8px 내어 선다. */
export function PopupList({ label, children }: PopupListProps) {
	return (
		<ul data-slot="popup-list" aria-label={label} className="m-0 -mx-2 flex list-none flex-col gap-0.5 p-0">
			{children}
		</ul>
	);
}

const TAG_TONE = {
	neutral: "text-ink-soft",
	warning: "text-status-changed",
} as const;

export interface PopupListItemProps
	extends Omit<ComponentProps<"button">, "className" | "style" | "type" | "children"> {
	/** 줄 이름(무엇인지). 한 줄로 줄인다. */
	label: ReactNode;
	/** 이름 오른쪽의 짧은 갈래 이름(`원문 바뀜` · `미확인`). */
	tag?: ReactNode;
	/** 갈래 이름의 결. `warning`은 원문 바뀜 색이다. */
	tone?: keyof typeof TAG_TONE;
	/** 이름 아래 흐린 한 줄 설명. */
	detail?: ReactNode;
}

/** 목록 한 줄: 올리거나 누르면 채움(`state-layer`)이 서는 단추. 이름 · 갈래 이름이 한 줄에, 설명이 그 아래에 선다. */
export function PopupListItem({ label, tag, tone = "neutral", detail, ...rest }: PopupListItemProps) {
	return (
		<li className="flex">
			<button
				{...rest}
				type="button"
				data-slot="popup-list-item"
				className={`state-layer flex min-h-8 w-full min-w-0 cursor-pointer flex-col justify-center gap-0.5 rounded-control border-0 bg-transparent px-2 py-1.5 text-start font-sans text-ink outline-none ${focusRing}`}
			>
				<span className="flex w-full min-w-0 items-baseline gap-2">
					<span className="min-w-0 flex-1 truncate font-medium text-type-label">{label}</span>
					{tag === undefined ? null : (
						<span className={`flex-none font-semibold text-type-caption ${TAG_TONE[tone]}`}>{tag}</span>
					)}
				</span>
				{detail === undefined ? null : (
					<span className="w-full min-w-0 truncate text-ink-soft text-type-caption">{detail}</span>
				)}
			</button>
		</li>
	);
}
