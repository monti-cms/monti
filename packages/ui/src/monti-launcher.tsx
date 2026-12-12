import { Kbd, MontiMotion, type MontiMotionState } from "@monti-cms/shared-ui";
import type { ComponentProps } from "react";
import { focusRing } from "./lib/focus-ring.ts";

export interface MontiLauncherProps
	extends Omit<ComponentProps<"button">, "className" | "style" | "children" | "type" | "onClick"> {
	/** 눈의 움직임: 쉬는 중 `idle`, 답을 만드는 중 `thinking`, 승인을 기다리는 중 `waiting` 등. */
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

/** 눈만 있는 알약의 크기: 곁의 버튼과 같은 높이에 가로로 조금 긴 알약. */
const PILL = { sm: "h-7 w-10", md: "h-8 w-11.5", lg: "h-9 w-13" } as const;
/** 글자가 붙은 모양의 크기. */
const LABELLED = { sm: "h-7 ps-1 pe-2.5", md: "h-8 ps-1.5 pe-3", lg: "h-9 ps-1.5 pe-3.5" } as const;
/**
 * 눈만 있는 알약 안의 눈 크기: 눈 Lottie(720 정사각)에서 실제 눈은 높이의 절반쯤을 차지하므로,
 * `ThinkingIndicator`(19px 알약에 28px 눈)와 같은 비율로 알약 높이의 ~1.35배로 채운다.
 */
const PILL_EYES = {
	sm: { size: "md" as const, scale: "scale-[1.32]" },
	md: { size: "lg" as const, scale: "scale-[0.88]" },
	lg: { size: "lg" as const, scale: "scale-100" },
} as const;

/**
 * Monti AI 패널을 여닫는 버튼. 기본은 테두리 없는 다홍 알약 가운데에 Monti 눈만 선다(글자 · 단축키 없음).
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
		: `justify-center bg-primary hover:bg-primary-hover active:scale-[0.97] ${PILL[size]}`;
	const pillEyes = PILL_EYES[size];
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
				<span aria-hidden="true" className="flex size-full items-center justify-center overflow-hidden rounded-full">
					<span className={`flex flex-none items-center justify-center ${pillEyes.scale}`}>
						<MontiMotion variant="eyes" state={state} size={pillEyes.size} />
					</span>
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
					className="absolute -end-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-semibold text-on-primary text-type-caption tabular-nums leading-none ring-2 ring-surface-0"
				>
					{count > 99 ? "99+" : count}
					{label ? <span className="sr-only">건 승인 대기</span> : null}
				</span>
			)}
		</button>
	);
}
