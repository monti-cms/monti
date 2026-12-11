import type { ReactNode } from "react";
import { BannerArea } from "../patterns/page-banner.tsx";

export interface FrameProps {
	/** 왼쪽의 `Sidebar`. */
	sidebar: ReactNode;
	/** 틀 자신의 띠(사이트 전체의 일). 페이지의 띠(`PageBanner`)는 그 아래에 선다. */
	banner?: ReactNode;
	/** 페이지 옆의 패널(`SidePanel`): 페이지를 스크롤하는 상자 옆에 서고 그 안에 서지 않는다. */
	panel?: ReactNode;
	/** 페이지(`PageColumn`). */
	children: ReactNode;
}

/**
 * 관리자 화면의 틀: 사이드바 | (띠 자리 + 스크롤하는 페이지) | 옆 패널. 창 높이를 차지하고 안쪽 창들이 각자 스크롤한다.
 * 페이지보다 넓은 표는 페이지 상자 안에서 가로로 스크롤하고 패널 밑으로 들어가지 않는다.
 */
export function Frame({ sidebar, banner, panel, children }: FrameProps) {
	return (
		<div className="mt-frame">
			{sidebar}
			<div className="mt-frame-main">
				<BannerArea banner={banner}>
					<div className="mt-frame-row">
						<main className="mt-frame-page">{children}</main>
						{panel}
					</div>
				</BannerArea>
			</div>
		</div>
	);
}

export interface PageColumnProps {
	/**
	 * `content`(기본): 880px(설정, 입력 화면). `list`: 양옆에 적어도 240px이 남을 때까지 880px, 그 뒤로 1200px까지 넓어진다(목록).
	 * `full`: 영역 너비를 다 쓰고 양옆 40px.
	 */
	width?: "content" | "list" | "full";
	children: ReactNode;
}

/** 모든 페이지가 놓이는 단: 가운데 정렬, 제목 위와 페이지 아래 40px, 양옆 48px(좁은 영역 16px). */
export function PageColumn({ width = "content", children }: PageColumnProps) {
	return (
		<div className="mt-page-column" data-width={width}>
			{children}
		</div>
	);
}
