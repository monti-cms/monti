import { Separator } from "@base-ui/react/separator";
import type { ComponentProps, ReactNode } from "react";
import { focusRing } from "../lib/utils.ts";

// 창과 옆 패널(상태 줄 팝업 · 발행 이력 등) 안의 고를 수 있는 줄 목록. 줄을 누르면 부르는 쪽이 대상으로 옮겨 가고, 창은 그대로 남는다.

export interface PopupListProps {
	/** 목록의 접근성 이름. */
	label: string;
	children: ReactNode;
}

/** 줄 목록. 패널 안에서는 좌우로 내어 제목과 세로줄을 맞추고, `Popover size="list"` 안에서는 4면 6px 여백을 그대로 따른다. */
export function PopupList({ label, children }: PopupListProps) {
	return (
		<ul
			data-slot="popup-list"
			aria-label={label}
			className="m-0 -mx-2.5 in-data-[size=list]:mx-0 flex list-none flex-col gap-0.5 p-0"
		>
			{children}
		</ul>
	);
}

const TAG_TONE = {
	neutral: "text-ink-soft",
	warning: "text-status-changed",
	danger: "text-danger",
} as const;

export interface PopupListItemProps
	extends Omit<ComponentProps<"button">, "className" | "style" | "type" | "children"> {
	/** 줄 이름(무엇인지). 기본은 한 줄로 줄이고, `wrap`이면 줄을 바꿔 끝까지 보인다. */
	label: ReactNode;
	/** 긴 경로처럼 끝의 이름을 가리면 안 되는 줄에서 줄바꿈을 허용한다. */
	wrap?: boolean;
	/** 오른쪽 칸의 짧은 갈래 이름(`원문 바뀜` · `미확인`). */
	tag?: ReactNode;
	/** 갈래 이름의 결. `warning`은 원문 바뀜 색, `danger`는 원문 삭제처럼 사라진 것의 빨강이다. */
	tone?: keyof typeof TAG_TONE;
	/** 이름 아래 흐린 한 줄 설명. */
	detail?: ReactNode;
	/** 지금 보고 있는 줄. 옆에 그 내용을 펼쳐 두는 목록에서 쓴다. */
	selected?: boolean;
}

/**
 * 목록 한 줄: 올리거나 누르면 채움(`state-layer`)이 서는 단추. 왼쪽 칸에 이름과 설명이 위아래로, 오른쪽 칸에 갈래 이름만 선다.
 * 기본은 왼쪽 칸 안에서 한 줄로 줄고, `wrap`을 주면 긴 경로도 끝까지 줄을 바꿔 보인다.
 */
export function PopupListItem({
	label,
	wrap = false,
	tag,
	tone = "neutral",
	detail,
	selected,
	...rest
}: PopupListItemProps) {
	return (
		<li className="flex">
			<button
				{...rest}
				type="button"
				data-slot="popup-list-item"
				aria-current={selected || undefined}
				className={`state-layer flex min-h-9 w-full min-w-0 cursor-pointer justify-between gap-4 rounded-control border-0 bg-transparent px-2.5 py-2 text-start font-sans text-ink outline-none aria-current:bg-selected ${wrap ? "items-start" : "items-center"} ${focusRing}`}
			>
				<span data-slot="popup-list-item-main" className="flex min-w-0 flex-1 flex-col gap-0.5">
					<span className={`${wrap ? "wrap-anywhere leading-5" : "truncate"} font-semibold text-type-label`}>
						{label}
					</span>
					{detail === undefined ? null : (
						<span data-slot="popup-list-item-detail" className="truncate text-ink-soft text-type-caption">
							{detail}
						</span>
					)}
				</span>
				{tag === undefined ? null : (
					<span
						data-slot="popup-list-item-tag"
						className={`flex-none whitespace-nowrap font-semibold text-type-caption ${wrap ? "leading-5" : ""} ${TAG_TONE[tone]}`}
					>
						{tag}
					</span>
				)}
			</button>
		</li>
	);
}

/** 갈래가 다른 줄 묶음 사이의 가로 선. 틀 바탕의 떠 있는 창에서도 보이도록 `line`으로 긋고, 어두운 팝오버에서는 `line-soft`로 선다. */
export function PopupListSeparator() {
	return (
		<Separator
			render={<li />}
			data-slot="popup-list-separator"
			className="mx-2.5 my-1.5 h-px bg-line in-data-[monti-surface=popover]:dark:bg-line-soft"
		/>
	);
}
