import type { ReactNode } from "react";
import { Separator } from "../components/ui/separator.tsx";

// 선 부품: 구역을 나누는 구분선(`Divider`)과, 안쪽 항목이 바깥 항목에 딸렸음을 왼쪽 세로선으로 보이는 분기선(`Branch`).

export interface DividerProps {
	/**
	 * `horizontal`(기본)은 팝오버 · 패널 · 대화상자 안 구역 사이의 1px 옅은 선(`line-soft`)으로 감싼 칸 폭을 채운다.
	 * `vertical`은 막대(일괄 작업 막대 등) 안 단추 묶음 사이의 18px 세로선(`line`)으로 양옆 4px을 띄운다.
	 */
	orientation?: "horizontal" | "vertical";
}

/** 구역 구분선. 원자 부품 `Separator`(1px `line-soft`)를 쓰고, 세로 막대 구분선만 18px 높이 · 진한 `line`으로 바꾼다. 어두운 화면의 떠 있는 판(`popover`)은 `line`과 같은 색이라 거기서만 `line-soft`로 선다. 위아래(좌우) 간격은 감싼 칸의 `gap`이 정한다. */
export function Divider({ orientation = "horizontal" }: DividerProps) {
	return (
		<Separator
			data-slot="divider"
			orientation={orientation}
			className={
				orientation === "vertical"
					? "mx-1 h-4.5 bg-line data-[orientation=vertical]:self-center in-data-[monti-surface=popover]:dark:bg-line-soft"
					: undefined
			}
		/>
	);
}

export interface BranchProps {
	/**
	 * `fields`(기본)는 고른 선택지에 딸린 하위 필드 묶음: 2px `line` 선 + 14px 들여쓰기로 감싼 칸 폭을 채운다.
	 * `tree`는 폴더 트리 같은 깊은 항목 한 줄: 1px `line-soft` 선 + 10px 들여쓰기에 아이콘 · 이름을 8px 간격 가로로 놓는다.
	 */
	variant?: "fields" | "tree";
	children: ReactNode;
}

/** 분기선. 안쪽 항목의 왼쪽에 세로선을 그어 바깥 항목에 딸렸음을 보인다. 깊이만큼의 들여쓰기는 부르는 쪽이 감싼 칸으로 준다. */
export function Branch({ variant = "fields", children }: BranchProps) {
	if (variant === "tree") {
		return (
			<span
				data-slot="branch"
				data-variant={variant}
				className="flex min-w-0 flex-1 items-center gap-2 border-line-soft border-s ps-2.5"
			>
				{children}
			</span>
		);
	}
	return (
		<div data-slot="branch" data-variant={variant} className="border-line border-s-2 ps-3.5">
			{children}
		</div>
	);
}
