import type { ReactNode } from "react";

export interface InsetBoxProps {
	/** 상자 안 내용. 세로로 10px 간격을 두고 쌓는다. */
	children: ReactNode;
}

/** 판 위에 한 칸 들어가 앉은 읽기 전용 상자(요약 · 미리보기). 채운 면 · 1px 옅은 선 · 14px 안쪽 여백. 고칠 수 없는 내용을 입력칸과 구별해 보인다. */
export function InsetBox({ children }: InsetBoxProps) {
	return (
		<div data-slot="inset-box" className="flex flex-col gap-2.5 rounded-around-2 border border-line-soft bg-fill p-3.5">
			{children}
		</div>
	);
}
