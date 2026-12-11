import type { ReactNode } from "react";
import { Count } from "../primitives/count.tsx";
import { CutText } from "../primitives/cut-text.tsx";

export interface ListSectionProps {
	/** 묶음 제목(13px 굵게). 이름표라 줄을 바꾼다. */
	title: ReactNode;
	/** 제목 뒤의 개수. */
	count?: ReactNode;
	/** 기다리는 것이 있으면 `warning`. */
	countTone?: "default" | "warning" | "danger";
	/** 묶음 전체에 하는 일(머리 끝). 머리 높이 안에 서서 머리 선을 밀지 않는다. */
	actions?: ReactNode;
	/** `ListSectionRow`들, 또는 표 하나(`Table`). */
	children: ReactNode;
}

/**
 * 제목 있는 행 목록(도구 › API 키). 머리는 끝의 것이 있든 없든 33px(제목 줄, 12px, `border-default` 선)라 아래 행이 움직이지 않는다.
 * 자기 바깥 여백이 없다: 묶음 사이는 놓는 쪽의 간격이다.
 */
export function ListSection({ title, count, countTone, actions, children }: ListSectionProps) {
	return (
		<section className="mt-list-section">
			<div className="mt-list-section-head">
				<h2 className="mt-list-section-title">
					{title}
					{count !== undefined && <Count tone={countTone}>{count}</Count>}
				</h2>
				{actions && <span className="mt-list-section-actions">{actions}</span>}
			</div>
			<div className="mt-list-section-body">{children}</div>
		</section>
	);
}

export interface ListSectionRowProps {
	/** 행의 이름(본문 글자, 잉크). 줄을 바꿀 뿐 자르지 않는다. */
	title: ReactNode;
	/** 이름 바로 뒤의 흐린 mono 값("…a1b2"). */
	titleCount?: ReactNode;
	/** 이름 아래 보조 줄(사람이 읽는 말은 sans 13, 식별자는 `metaMono`로 mono 12). 값이라 길면 잘린다. */
	meta?: ReactNode;
	metaTone?: "muted" | "subtle" | "faint" | "danger";
	metaMono?: boolean;
	/** 쓰지 않는 행: 이름이 흐리다. */
	muted?: boolean;
	/** 끝의 글자 버튼들 또는 컨트롤 하나(320px 칸). 행을 키우지 않는다. */
	end?: ReactNode;
	/** 끝이 입력 컨트롤이면 320px 칸에 세운다. */
	control?: boolean;
}

/** 설정 한 줄: 52px(이름만) 또는 74px(보조 줄). 보기만 하는 줄이라 가리켜도 바탕이 바뀌지 않는다. */
export function ListSectionRow({
	title,
	titleCount,
	meta,
	metaTone = "muted",
	metaMono,
	muted,
	end,
	control,
}: ListSectionRowProps) {
	return (
		<div className="mt-list-section-row" data-meta={meta !== undefined || undefined}>
			<div className="mt-list-section-text">
				<span className="mt-list-section-name" data-muted={muted || undefined}>
					{title}
					{titleCount !== undefined && <Count>{titleCount}</Count>}
				</span>
				{meta !== undefined && (
					<span className="mt-list-section-meta" data-tone={metaTone}>
						<CutText mono={metaMono}>{meta}</CutText>
					</span>
				)}
			</div>
			{end !== undefined && (
				<span className="mt-list-section-end" data-control={control || undefined}>
					{end}
				</span>
			)}
		</div>
	);
}
