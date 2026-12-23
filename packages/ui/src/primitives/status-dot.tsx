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
	/** 상태와 함께 알릴 한마디(`원문 바뀜`). 상태 이름 뒤에 가운뎃점을 두고 주황 글자로 잇는다. 자리가 모자라면 이 말만 말줄임한다. */
	note?: ReactNode;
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

function StatusContent({ status, label = STATUS_LABELS[status], note }: StatusDotProps) {
	return (
		<>
			<StatusGlyph status={status} />
			<span className="flex-none">{label}</span>
			{note ? (
				<>
					<span aria-hidden="true" className="text-ink-soft">
						·
					</span>
					<span className="min-w-0 truncate font-semibold text-status-changed">{note}</span>
				</>
			) : null}
		</>
	);
}

/**
 * 글의 발행 상태를 점 모양과 색으로 알린다(글자는 회색). 발행됨(초록 점) · 바뀜(주황 점) · 초안(빈 원) · 미번역(가로선).
 * 상태 줄 왼쪽에서는 좌우 6px로 언어 메뉴 옆에 붙고, 맨 앞에 서면 언어 메뉴의 글자 자리(10px)에 맞춘다.
 */
export function StatusDot(props: StatusDotProps) {
	return (
		<span
			data-slot="status"
			data-status={props.status}
			className="inline-flex h-5 max-w-full items-center gap-1.5 whitespace-nowrap rounded-control in-data-[slot=status-bar-start]:px-1.5 ps-2 pe-2.5 text-ink-soft text-type-label in-data-[slot=status-bar-start]:first:ps-2.5"
		>
			<StatusContent {...props} />
		</span>
	);
}

/** 카드 제목 아래의 상태 한 줄. `StatusDot`과 같은 표시를 여백 없이 작은 글자로 세운다. */
export function StatusLine(props: StatusDotProps) {
	return (
		<span
			data-slot="status-line"
			data-status={props.status}
			className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-ink-soft text-type-caption"
		>
			<StatusContent {...props} />
		</span>
	);
}
