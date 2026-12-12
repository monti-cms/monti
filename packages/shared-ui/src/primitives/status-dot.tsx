import type { ReactNode } from "react";

const LABELS = { draft: "초안", changed: "바뀜", published: "발행됨" } as const;

export type PublishStatus = keyof typeof LABELS;

export interface StatusDotProps {
	status: PublishStatus;
	/** 점 옆 단어. 없으면 상태 이름(초안·바뀜·발행됨)을 쓴다. */
	label?: ReactNode;
}

/** 글의 발행 상태를 점과 짧은 단어로 알린다. 초안은 빈 원, 바뀜은 주황 원, 발행됨은 초록 원. 단어가 늘 함께 선다. */
export function StatusDot({ status, label = LABELS[status] }: StatusDotProps) {
	return (
		<span data-slot="status" className="inline-flex items-center gap-1.5 text-ink text-type-chip">
			<span
				data-slot="status-dot"
				data-status={status}
				aria-hidden="true"
				className="size-1.5 shrink-0 rounded-full data-[status=draft]:border-[1.5px] data-[status=draft]:border-status-dot data-[status=changed]:bg-status-changed data-[status=draft]:bg-transparent data-[status=published]:bg-status-published"
			/>
			{label}
		</span>
	);
}
