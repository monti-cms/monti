import type { ComponentProps } from "react";
import { Kbd, MontiMotion, type MontiMotionState } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

export interface MontiLauncherProps
	extends Omit<ComponentProps<"button">, "className" | "style" | "children" | "type" | "onClick"> {
	/** 눈의 움직임: 대기 `idle`, 작업 중 `working`, 결과 도착 `result`, 완료 `done`, 문제 `problem`. */
	state?: MontiMotionState;
	/** 눈 옆 글자(`Monti`). 글자도 단축키도 없으면 다홍 알약 위에 눈만 서고, 이름은 `ariaLabel`로 읽힌다. */
	label?: string;
	/** 글자가 없을 때 화면 읽기 프로그램에 읽힐 이름. */
	ariaLabel?: string;
	/** 단축키 키캡들(`["⌘", "J"]`). 주면 알약 대신 눈 · 글자 · 키캡이 나란한 모양으로 선다. */
	shortcut?: readonly string[];
	/** 승인을 기다리는 요청 수. 1 이상이면 다홍 숫자 점이 붙는다. */
	badgeCount?: number;
	/** 패널이 열려 있으면 `aria-pressed`로 알린다. 글자 모양은 selected 채움으로도 보인다(알약은 곁의 열린 패널이 보여 준다). */
	active?: boolean;
	/** 높이. sm 28px · md 32px · lg 36px(목록 머리의 `+ 새 글`, 편집 화면의 `발행하기` 곁). */
	size?: "sm" | "md" | "lg";
	onClick?: () => void;
}

/** 베개 눈 단독 버튼 크기(원본 720:497 = 1.45:1 비율 그대로). */
const PILL = { sm: "h-6 aspect-[720/497]", md: "h-7 aspect-[720/497]", lg: "h-[31px] aspect-[720/497]" } as const;
/** 글자가 붙은 모양의 크기. */
const LABELLED = { sm: "h-7 ps-1 pe-2.5", md: "h-8 ps-1.5 pe-3", lg: "h-9 ps-1.5 pe-3.5" } as const;

/**
 * Monti AI 패널을 여닫는 버튼. 기본은 베개 바탕까지 포함된 Monti 눈만 선다(글자 · 단축키 없음).
 * 곁의 버튼과 같은 높이로 서고, 오른쪽 위에 기다리는 승인 수가 붙는다. 글자(`label`)나 단축키(`shortcut`)를 주면 눈 옆에 그것들이 선다.
 * Tooltip이 감쌀 수 있게 남은 속성과 ref를 버튼에 그대로 넘긴다.
 */
export function MontiLauncher({
	state = "idle",
	label,
	ariaLabel = "Monti AI 열기",
	shortcut,
	badgeCount,
	active = false,
	size = "md",
	onClick,
	...rest
}: MontiLauncherProps) {
	const count = badgeCount !== undefined && badgeCount > 0 ? badgeCount : undefined;
	const keys = shortcut && shortcut.length > 0 ? shortcut : undefined;
	const labelled = Boolean(label) || keys !== undefined;
	const shape = labelled
		? `gap-2 text-ink hover:bg-hover data-active:bg-selected ${LABELLED[size]}`
		: `justify-center bg-transparent hover:[--monti-brand-eye:var(--monti-brand-eye-hover)] active:scale-[0.97] ${PILL[size]}`;
	return (
		<button
			{...rest}
			type="button"
			data-slot="monti-launcher"
			data-shape={labelled ? "labelled" : "pill"}
			data-active={active || undefined}
			aria-pressed={active}
			aria-label={label ? undefined : count === undefined ? ariaLabel : `${ariaLabel}, ${count}건 승인 대기`}
			onClick={onClick}
			className={`relative inline-flex flex-none cursor-pointer items-center rounded-full border-0 p-0 font-sans font-semibold text-type-control outline-none transition-[background-color,filter,scale] ${shape} ${focusRing}`}
		>
			{labelled ? (
				<MontiMotion variant="eyes" state={state} size="sm" />
			) : (
				<span
					aria-hidden="true"
					className="flex size-full items-center justify-center [&>[data-slot=monti-motion]]:size-full"
				>
					<MontiMotion variant="eyes" state={state} size="md" />
				</span>
			)}
			{label ? <span className="whitespace-nowrap">{label}</span> : null}
			{keys ? (
				<span data-slot="monti-launcher-shortcut" className="flex items-center gap-0.5">
					{keys.map((key) => (
						<Kbd key={key}>{key}</Kbd>
					))}
				</span>
			) : null}
			{count === undefined ? null : (
				<span
					data-slot="monti-launcher-badge"
					className="absolute -end-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 font-semibold text-surface-1 text-type-caption tabular-nums leading-none ring-2 ring-surface-1"
				>
					{count > 99 ? "99+" : count}
					{label ? <span className="sr-only">건 승인 대기</span> : null}
				</span>
			)}
		</button>
	);
}
