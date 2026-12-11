import type { ReactNode } from "react";
import { Separator } from "../primitives/separator.tsx";

export interface ToolbarProps {
	/** 화면 읽기 이름("글 거르기"). */
	label: string;
	/**
	 * `page`: 제목 아래의 48px 줄(`height-toolbar`). `head`: 표의 열 이름 줄 자리에 서는 36px 줄(`height-thead`, 아래 선, 12px 500 흐림):
	 * 표 대신 격자를 보이는 화면의 거르기와 정렬.
	 */
	size?: "page" | "head";
	/** 왼쪽 묶음: 거르는 조건(`FilterButton` · `FilterChip`), 검색. 첫 상자는 시작 선에서 시작한다. */
	children?: ReactNode;
	/** 오른쪽 묶음(보기 전환, 정렬). 두 묶음 사이에 짧은 세로선이 선다(`page`). */
	end?: ReactNode;
}

/** 페이지 툴바. 행을 골라도 바뀌지 않는다(일괄 막대는 열 이름 줄 자리에 선다). */
export function Toolbar({ label, size = "page", children, end }: ToolbarProps) {
	return (
		<div className="mt-toolbar" role="toolbar" aria-label={label} data-size={size}>
			<div className="mt-toolbar-start">{children}</div>
			{end !== undefined && (
				<div className="mt-toolbar-end">
					{size === "page" && children !== undefined && <Separator orientation="vertical" length="control" flush />}
					{end}
				</div>
			)}
		</div>
	);
}
