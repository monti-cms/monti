import type { ReactNode } from "react";

// 작은 표시 부품: 개수 알약(`CountBadge`)과 입력칸 옆에 붙는 고정 글자(`FieldAffix`).

export interface CountBadgeProps {
	/** 개수. 숫자 폭이 흔들리지 않게 `tabular-nums`로 그린다. */
	children: ReactNode;
	/**
	 * `neutral`(기본)은 채운 면에 진한 굵은 글자(필터 · 정렬 단추 안 고른 개수).
	 * `primary`는 주색 면에 흰 글자로 한 단 더 도드라진다(끌어 옮기는 묶음의 개수).
	 */
	tone?: "neutral" | "primary";
}

/** 개수 알약. 둥근 끝(`rounded-full`)과 6px 좌우 여백으로 한두 자리 숫자를 감싼다. */
export function CountBadge({ tone = "neutral", children }: CountBadgeProps) {
	return (
		<span
			data-slot="count-badge"
			data-tone={tone}
			className={
				tone === "primary"
					? "shrink-0 rounded-full bg-primary px-1.5 py-0.5 font-medium text-on-primary text-type-caption tabular-nums"
					: "shrink-0 rounded-full bg-fill px-1.5 font-semibold text-ink text-type-caption tabular-nums"
			}
		>
			{children}
		</span>
	);
}

export interface FieldAffixProps {
	/** 입력칸 뒤에 고정으로 붙는 글자(확장자 `.png` · 단위). 고칠 수 없는 부분이다. */
	children: ReactNode;
	/** 시험 · 바깥 코드가 찾을 `data-slot`. 기본 `field-affix`. */
	slot?: string;
}

/** 입력칸(`Input size="md"`, 32px) 옆에 같은 높이로 붙는 고정 글자 칸. 채운 면 · 고정폭 흐린 글자로 고칠 수 없음을 보인다. */
export function FieldAffix({ children, slot = "field-affix" }: FieldAffixProps) {
	return (
		<span
			data-slot={slot}
			className="inline-flex h-8 shrink-0 items-center rounded-control bg-fill px-2.5 font-mono text-ink-soft text-type-caption"
		>
			{children}
		</span>
	);
}
