import type { ComponentProps } from "react";
import { MontiMotion, type MontiMotionState } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

export interface MontiPetProps
	extends Omit<ComponentProps<"button">, "className" | "style" | "children" | "type" | "onClick"> {
	/** 몸 전체의 움직임: 대기 `idle`, 작업 중 `working`, 결과 도착 `result`, 완료 `done`, 문제 `problem`. */
	state?: MontiMotionState;
	/** 화면 읽기 프로그램에 읽힐 이름. */
	ariaLabel?: string;
	/** 승인을 기다리는 요청 수. 1 이상이면 다홍 숫자 점이 붙는다. */
	badgeCount?: number;
	onClick?: () => void;
}

/**
 * 화면 구석에 사는 Monti 펫: 몸 전체가 움직이는 Monti가 감싸는 원 · 카드 없이 그대로 선 버튼이다.
 * 가리키면 살짝 떠오르고, 누르면 조금 눌린다. 오른쪽 위에 기다리는 승인 수가 붙는다.
 * Tooltip이 감쌀 수 있게 남은 속성과 ref를 버튼에 그대로 넘긴다.
 */
export function MontiPet({ state = "idle", ariaLabel = "Monti AI 열기", badgeCount, onClick, ...rest }: MontiPetProps) {
	const count = badgeCount !== undefined && badgeCount > 0 ? badgeCount : undefined;
	return (
		<button
			{...rest}
			type="button"
			data-slot="monti-pet"
			aria-label={count === undefined ? ariaLabel : `${ariaLabel}, ${count}건 승인 대기`}
			onClick={onClick}
			className={`relative inline-flex flex-none cursor-pointer select-none rounded-2xl border-0 bg-transparent p-0 outline-none transition-transform hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none ${focusRing}`}
		>
			<MontiMotion variant="logo" state={state} size="lg" />
			{count === undefined ? null : (
				<span
					data-slot="monti-pet-badge"
					className="absolute end-0 top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-eye px-1.5 font-sans font-semibold text-on-brand text-type-caption tabular-nums leading-none ring-2 ring-surface-1"
				>
					{count > 99 ? "99+" : count}
				</span>
			)}
		</button>
	);
}
