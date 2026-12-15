import type { ReactNode } from "react";
import loop from "../../assets/monti-loop.json";
import { cn } from "../../lib/utils.ts";

// AI가 제안한 값은 값이나 컨트롤을 칠하지 않고, 이름 옆에 Monti가 손끝으로 그은 한 고리 하나로만 알린다.
// 사람이 받거나 고치면 쓰는 쪽에서 `ai`를 떼고, 고리도 함께 사라진다.

export interface AiMarkProps {
	/** 컨트롤의 `aria-describedby`가 가리킬 이름. 고리의 글은 컨트롤 이름이 아니라 설명으로 읽힌다. */
	id?: string;
}

/** AI가 제안한 값의 표시. 24×14px 빨간 한 고리이고, 화면 읽기 프로그램에는 `Monti가 제안한 값`으로 읽힌다. */
export function AiMark({ id }: AiMarkProps) {
	return (
		<span id={id} data-slot="ai-mark" className="relative inline-flex flex-none text-brand">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox={loop.viewBox}
				aria-hidden="true"
				className="h-3.5 w-6"
				fill="currentColor"
			>
				<path d={loop.d} />
			</svg>
			<span className="sr-only">Monti가 제안한 값</span>
		</span>
	);
}

/** 이름이 붙은 컨트롤(체크박스 · 라디오 · 스위치) 오른쪽 6px에 고리를 세운다. `markId`가 없으면 그대로 둔다. */
export function AiMarked({
	markId,
	fullWidth = false,
	children,
}: {
	markId: string | undefined;
	fullWidth?: boolean;
	children: ReactNode;
}) {
	if (!markId) return children;
	return (
		<span className={cn("items-center gap-1.5", fullWidth ? "flex h-full w-full pe-2" : "inline-flex max-w-full")}>
			{children}
			<AiMark id={markId} />
		</span>
	);
}

/** 컨트롤의 설명 목록 뒤에 고리를 더한다. */
export function describedBy(own: string | undefined, markId: string | undefined) {
	return [own, markId].filter(Boolean).join(" ") || undefined;
}
