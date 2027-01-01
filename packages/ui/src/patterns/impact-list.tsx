import type { ReactNode } from "react";

// 확인 대화상자 안에서, 확인하면 함께 달라지는 것을 하나씩 짚는 목록.

export interface ImpactListProps {
	/** `ImpactItem`들. */
	children: ReactNode;
}

/** 채운 면 안에 가는 선으로 나눈 영향 목록. */
export function ImpactList({ children }: ImpactListProps) {
	return (
		<ul
			data-slot="impact-list"
			className="m-0 flex list-none flex-col divide-y divide-line-soft rounded-control bg-fill p-0"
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

export interface ImpactItemProps {
	/** 달라지는 것의 이름. 길면 줄을 바꿔 끝까지 보인다. */
	name: ReactNode;
	/** 오른쪽에 서는 짧은 작업 이름(`필드 삭제`). */
	tag: ReactNode;
	/** 작업의 결. `danger`는 지워지는 것, `warning`은 크게 달라지는 것이다. */
	tone?: keyof typeof TAG_TONE;
	/** 이름 아래의 결과 설명. */
	children?: ReactNode;
}

/** 영향 하나: 왼쪽에 이름, 오른쪽에 작업 이름, 아래에 결과 설명. */
export function ImpactItem({ name, tag, tone = "neutral", children }: ImpactItemProps) {
	return (
		<li data-slot="impact-item" data-tone={tone} className="flex flex-col gap-0.5 px-3 py-2.5">
			<div className="flex items-baseline justify-between gap-3">
				<span data-slot="impact-item-name" className="wrap-anywhere min-w-0 font-semibold text-ink text-type-control">
					{name}
				</span>
				<span
					data-slot="impact-item-tag"
					className={`flex-none whitespace-nowrap font-semibold text-type-caption ${TAG_TONE[tone]}`}
				>
					{tag}
				</span>
			</div>
			{children === undefined ? null : (
				<span data-slot="impact-item-note" className="text-ink-soft text-type-caption">
					{children}
				</span>
			)}
		</li>
	);
}
