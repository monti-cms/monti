import type { ReactNode } from "react";

const LABELS = { draft: "초안", changed: "바뀜", published: "발행됨" } as const;
/** 상태 이름. 점만 그리는 자리(언어 메뉴)는 이 이름을 화면 읽기용으로 붙인다. */
export const STATUS_LABELS = { ...LABELS, untranslated: "미번역" } as const;

export type PublishStatus = keyof typeof LABELS;
export type StatusDotValue = keyof typeof STATUS_LABELS;

export interface StatusDotProps {
	status: StatusDotValue;
	/** 점 옆 단어. 없으면 상태 이름(초안·바뀜·발행됨·미번역)을 쓴다. */
	label?: ReactNode;
}

const GLYPH =
	"size-2.5 shrink-0 data-[status=changed]:text-status-changed data-[status=published]:text-status-published";

/** 점 모양만. 색도 스스로 진다(바뀜 주황 · 발행됨 초록 · 나머지는 글자 색). */
export function StatusGlyph({ status }: { status: StatusDotValue }) {
	if (status === "untranslated") {
		return (
			<svg data-slot="status-dot" data-status={status} viewBox="0 0 12 12" className={GLYPH} aria-hidden="true">
				<rect x="2" y="5.25" width="8" height="1.5" rx="0.75" fill="currentColor" />
			</svg>
		);
	}
	if (status === "draft") {
		return (
			<svg data-slot="status-dot" data-status={status} viewBox="0 0 12 12" className={GLYPH} aria-hidden="true">
				<circle cx="6" cy="6" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
			</svg>
		);
	}
	return (
		<svg data-slot="status-dot" data-status={status} viewBox="0 0 12 12" className={GLYPH} aria-hidden="true">
			<circle cx="6" cy="6" r="3.5" fill="currentColor" />
		</svg>
	);
}

/** 글의 발행 상태를 점 모양과 색으로 알린다(글자는 회색). 발행됨(초록 점) · 바뀜(주황 점) · 초안(빈 원) · 미번역(가로선). */
export function StatusDot({ status, label = STATUS_LABELS[status] }: StatusDotProps) {
	return (
		<span
			data-slot="status"
			data-status={status}
			className="inline-flex h-5 items-center gap-1.5 rounded-control ps-2 pe-2.5 text-ink-soft text-type-label"
		>
			<StatusGlyph status={status} />
			{label}
		</span>
	);
}
