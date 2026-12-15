import type { ComponentProps } from "react";
import { type MontiEyesState, MontiMotion } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

export interface MontiLauncherProps
	extends Omit<ComponentProps<"button">, "className" | "style" | "children" | "type" | "onClick"> {
	/** 눈의 움직임: 대기 `idle`, 작업 중 `working`, 결과 도착 `result`, 완료 `done`, 문제 `problem`. */
	state?: MontiEyesState;
	/** 눈 옆 글자. */
	label?: string;
	/** 승인을 기다리는 요청 수. 1 이상이면 숫자 배지가 붙는다. */
	badgeCount?: number;
	/** 창이 열려 있으면 사이드바의 고른 항목과 같은 회색으로 서고 `aria-pressed`로 알린다. */
	active?: boolean;
	onClick?: () => void;
}

/** Monti 창을 여닫는 버튼. 상태 줄 오른쪽 끝에 움직이는 눈 · `Monti` · 승인 대기 배지가 나란히 선다. */
export function MontiLauncher({
	state = "idle",
	label = "Monti",
	badgeCount,
	active = false,
	onClick,
	...rest
}: MontiLauncherProps) {
	const count = badgeCount !== undefined && badgeCount > 0 ? badgeCount : undefined;
	return (
		<button
			{...rest}
			type="button"
			data-slot="monti-launcher"
			data-active={active || undefined}
			aria-pressed={active}
			onClick={onClick}
			className={`state-layer inline-flex h-8 flex-none cursor-pointer items-center gap-2 rounded-control border-0 bg-transparent ps-2 pe-2.5 font-sans font-semibold text-ink text-type-label outline-none transition-[--state-layer,background-color,transform] duration-150 ease-out active:scale-[0.97] data-active:bg-selected motion-reduce:transition-none ${focusRing}`}
		>
			<MontiMotion variant="eyes" state={state} size="sm" />
			<span className="whitespace-nowrap">{label}</span>
			{count === undefined ? null : (
				<span
					data-slot="monti-launcher-badge"
					className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 font-semibold text-on-brand text-type-caption tabular-nums leading-none"
				>
					{count > 99 ? "99+" : count}
					<span className="sr-only">건 승인 대기</span>
				</span>
			)}
		</button>
	);
}
