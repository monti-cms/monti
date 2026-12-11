import { type ReactNode, useId } from "react";

export interface SectionProps {
	/** 절 제목. 이름표라 줄을 바꾼다. */
	title: ReactNode;
	/** `grid`의 제목 아래 풀이(12px 흐림, 190px 안에서 줄 바꿈). */
	description?: ReactNode;
	/** 필드들(또는 설정 줄들). */
	children: ReactNode;
	/**
	 * `flow`(기본): 왼쪽 열에 제목(`text-title`), 옆에 필드(사이 24px), 좁으면 필드가 제목 아래로 내려간다.
	 * `grid`: 설정 · 도구 페이지의 절. 200px 제목 열(14px 600)과 풀이, 40px 뒤에 20px 간격의 필드, 위아래 28px.
	 */
	layout?: "flow" | "grid";
	/** `grid`의 좁은 제목 열(160px, 사이 32px). */
	titleWidth?: "default" | "narrow";
	/** 좁은 열 안의 절: 필드를 늘 제목 아래에 둔다(선 없음). */
	stacked?: boolean;
	/** 좁은 열 안의 선택지 묶음: 위아래 20px, 제목과 선택지 사이 12px(선 없음). */
	dense?: boolean;
	/** 마지막 절: 아래 선이 없다. */
	last?: boolean;
	/** 위험 구역: 제목이 위험색. */
	tone?: "danger";
	/** 링크가 닿는 앵커. */
	id?: string;
}

/** 설정 화면의 한 절: 제목과 필드, 그 아래 가는 선(`border-muted`). */
export function Section({
	title,
	description,
	children,
	layout = "flow",
	titleWidth = "default",
	stacked,
	dense,
	last,
	tone,
	id,
}: SectionProps) {
	const titleId = useId();
	const ruled = !(last || stacked || dense);
	return (
		<section
			className="mt-section"
			id={id}
			aria-labelledby={titleId}
			data-layout={layout}
			data-title-width={titleWidth}
			data-stacked={stacked || undefined}
			data-dense={dense || undefined}
			data-ruled={ruled || undefined}
			data-tone={tone}
		>
			<div className="mt-section-head">
				<h2 className="mt-section-title" id={titleId}>
					{title}
				</h2>
				{description !== undefined && <p className="mt-section-description">{description}</p>}
			</div>
			<div className="mt-section-body">{children}</div>
		</section>
	);
}
