import type { ReactNode } from "react";

const LABELS = { draft: "초안", changed: "바뀜", published: "발행됨" } as const;
const EXTENDED_LABELS = { ...LABELS, untranslated: "미번역" } as const;

export type PublishStatus = keyof typeof LABELS;
export type StatusDotValue = keyof typeof EXTENDED_LABELS;

export interface StatusDotProps {
	status: StatusDotValue;
	/** 점 옆 단어. 없으면 상태 이름(초안·바뀜·발행됨·미번역)을 쓴다. */
	label?: ReactNode;
}

/** 글의 발행 상태를 점과 같은 의미 색 단어로 알린다. 초안은 중립 원, 미번역은 점선 원, 바뀜은 주황 원, 발행됨은 초록 원. */
export function StatusDot({ status, label = EXTENDED_LABELS[status] }: StatusDotProps) {
	return (
		<span
			data-slot="status"
			data-status={status}
			className="inline-flex items-center gap-1.5 font-medium text-type-chip data-[status=changed]:text-status-changed data-[status=draft]:text-label data-[status=published]:text-status-published data-[status=untranslated]:text-muted"
		>
			<span
				data-slot="status-dot"
				data-status={status}
				aria-hidden="true"
				className="size-1.5 shrink-0 rounded-full data-[status=untranslated]:border data-[status=untranslated]:border-status-dot data-[status=untranslated]:border-dashed data-[status=changed]:bg-status-changed data-[status=draft]:bg-status-dot data-[status=published]:bg-status-published data-[status=untranslated]:bg-transparent"
			/>
			{label}
		</span>
	);
}
