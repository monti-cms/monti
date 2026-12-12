import type { ReactNode } from "react";

const LABELS = { draft: "초안", changed: "바뀜", published: "발행됨" } as const;

export type PublishStatus = keyof typeof LABELS;

export interface StatusDotProps {
	status: PublishStatus;
	/** 점 옆 단어. 없으면 상태 이름(초안·바뀜·발행됨)을 쓴다. */
	label?: ReactNode;
}

/** 글의 발행 상태를 점과 짧은 단어로 알린다. 색만으로 알리지 않도록 단어가 늘 함께 선다. */
export function StatusDot({ status, label = LABELS[status] }: StatusDotProps) {
	return (
		<span className="monti:inline-flex monti:items-center monti:gap-6 monti:text-ink monti:text-type-chip">
			<span className="monti-status-dot" data-status={status} aria-hidden="true" />
			{label}
		</span>
	);
}
