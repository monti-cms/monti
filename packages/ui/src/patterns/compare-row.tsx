import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";

export interface CompareRowProps {
	/** 비교하는 항목 이름(필드 이름 · `슬러그` · `본문`). */
	label: ReactNode;
	/** 내 작업본 값. 채운 면에 진한 글자로 선다. 여러 줄이면 `<p>`를 4px 간격으로 쌓는다. */
	mine: ReactNode;
	/** 최신본 값. 안쪽 1px 선 상자에 흐린 글자로 선다. */
	latest: ReactNode;
	/** 슬러그 · 코드처럼 고정폭 글꼴로 보일 값. */
	mono?: boolean;
}

/**
 * 두 판의 값 비교 한 줄(동시 수정 충돌): 위 1px 옅은 선 아래 항목 이름, 그 아래 [내 작업본 | 최신본] 두 상자를 나란히 놓는다.
 * 끊을 곳이 없는 긴 값(주소)도 자기 상자 안에서 줄을 바꾼다. 내 것은 채운 면, 최신본은 선 상자로 어느 쪽이 지금 내 화면에 있는 것인지 구별한다.
 */
export function CompareRow({ label, mine, latest, mono = false }: CompareRowProps) {
	return (
		<div data-slot="compare-row" className="flex flex-col gap-1 border-line-soft border-t pt-2.5">
			<span className="font-semibold text-ink-soft text-type-caption">{label}</span>
			<div className="grid grid-cols-2 gap-3 text-type-menu">
				<div
					data-slot="compare-mine"
					className={cn(
						"wrap-anywhere flex min-w-0 flex-col gap-1 rounded-control bg-fill p-2.5 text-ink",
						mono && "font-mono",
					)}
				>
					{mine}
				</div>
				<div
					data-slot="compare-latest"
					className={cn(
						"wrap-anywhere flex min-w-0 flex-col gap-1 rounded-control p-2.5 text-ink-soft ring-1 ring-line ring-inset",
						mono && "font-mono",
					)}
				>
					{latest}
				</div>
			</div>
		</div>
	);
}
