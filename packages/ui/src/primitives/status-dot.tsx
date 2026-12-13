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
				className="size-2.5 shrink-0"
				aria-hidden="true"
			>
				<rect x="2" y="5.25" width="8" height="1.5" rx="0.75" fill="currentColor" />
			</svg>
		);
	}
	if (status === "draft") {
		return (
			<svg
				data-slot="status-dot"
				data-status={status}
				viewBox="0 0 12 12"
				className="size-2.5 shrink-0"
				aria-hidden="true"
			>
				<circle cx="6" cy="6" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
			</svg>
		);
	}
	return (
		<svg
			data-slot="status-dot"
			data-status={status}
			viewBox="0 0 12 12"
			className="size-2.5 shrink-0"
			aria-hidden="true"
		>
			<circle cx="6" cy="6" r="3.5" fill="currentColor" />
		</svg>
	);
}

/** 글의 발행 상태를 틴트 배지로 알린다. 발행됨(초록) · 바뀜(주황) · 초안(빈 원) · 미번역(가로선). */
export function StatusDot({ status, label = EXTENDED_LABELS[status] }: StatusDotProps) {
	return (
		<span
			data-slot="status"
			data-status={status}
			className="inline-flex h-6 items-center gap-1.5 rounded-md ps-2 pe-2.5 font-semibold text-type-label data-[status=changed]:bg-status-changed-bg data-[status=draft]:bg-fill data-[status=published]:bg-status-published-bg data-[status=untranslated]:bg-fill data-[status=changed]:text-status-changed data-[status=draft]:text-label data-[status=published]:text-status-published data-[status=untranslated]:text-muted"
		>
			<StatusGlyph status={status} />
			{label}
		</span>
	);
}
