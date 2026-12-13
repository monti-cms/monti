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

function StatusGlyph({ status }: { status: StatusDotValue }) {
	if (status === "untranslated") {
		return (
			<svg
				data-slot="status-dot"
				data-status={status}
				viewBox="0 0 12 12"
				className="size-3 shrink-0"
				aria-hidden="true"
			>
				<rect x="2.25" y="5.25" width="7.5" height="1.5" rx="0.75" fill="currentColor" opacity="0.75" />
			</svg>
		);
	}
	if (status === "draft") {
		return (
			<svg
				data-slot="status-dot"
				data-status={status}
				viewBox="0 0 12 12"
				className="size-3 shrink-0"
				aria-hidden="true"
			>
				<circle
					cx="6"
					cy="6"
					r="4.25"
					fill="none"
					stroke="currentColor"
					strokeOpacity="0.8"
					strokeWidth="1.4"
					strokeDasharray="2.2 2.2"
				/>
			</svg>
		);
	}
	const fillClass = status === "changed" ? "fill-status-dot-changed" : "fill-status-published";
	return (
		<svg data-slot="status-dot" data-status={status} viewBox="0 0 12 12" className="size-3 shrink-0" aria-hidden="true">
			<circle cx="6" cy="6" r="4" className={fillClass} />
		</svg>
	);
}

/** 글의 발행 상태를 도형과 의미 색으로 알린다. 미번역(가로선) · 초안(점선 빈 원) · 바뀜(주황 원) · 발행됨(에메랄드 원). */
export function StatusDot({ status, label = EXTENDED_LABELS[status] }: StatusDotProps) {
	return (
		<span
			data-slot="status"
			data-status={status}
			className="inline-flex items-center gap-1.5 font-medium text-type-chip data-[status=changed]:text-status-changed data-[status=draft]:text-label data-[status=published]:text-status-published data-[status=untranslated]:text-muted"
		>
			<StatusGlyph status={status} />
			{label}
		</span>
	);
}
