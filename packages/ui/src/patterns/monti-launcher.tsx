import { type ComponentProps, useId } from "react";
import { Kbd, MontiMotion, type MontiMotionState } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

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

/**
 * 연속 곡률(G2) 슈퍼타원 알약 클립 경로(`objectBoundingBox` 0–1 정규화 좌표).
 * CSS `rounded-full`은 직선(곡률 0)과 반원이 한 점에서 만나 뚝 끊겨 보이므로, 4개의 대칭 큐빅 베지어로 매끄럽게 잇는다.
 */
const PILL_CLIP_PATH =
	"M 0.5 0 C 0.87 0 1 0.13 1 0.5 C 1 0.87 0.87 1 0.5 1 C 0.13 1 0 0.87 0 0.5 C 0 0.13 0.13 0 0.5 0 Z";
/** 눈만 있는 알약의 크기: 꽉 찬 다홍 도형이라 곁의 사각 버튼보다 시각적으로 한 단계 작게 잡는다. */
const PILL = { sm: "h-6 w-8.5", md: "h-7 w-10", lg: "h-8 w-11" } as const;
/** 글자가 붙은 모양의 크기. */
const LABELLED = { sm: "h-7 ps-1 pe-2.5", md: "h-8 ps-1.5 pe-3", lg: "h-9 ps-1.5 pe-3.5" } as const;
/**
 * 눈만 있는 알약 안의 눈 크기: 눈 Lottie(720 정사각)에서 실제 눈은 높이의 절반쯤을 차지하므로,
 * `ThinkingIndicator`(19px 알약에 28px 눈)와 같은 비율로 알약 높이의 ~1.35배로 채운다.
 */
const PILL_EYES = {
	sm: { size: "md" as const, scale: "scale-[1.12]" },
	md: { size: "md" as const, scale: "scale-[1.32]" },
	lg: { size: "lg" as const, scale: "scale-[0.88]" },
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
	const clipId = useId();
	const count = badgeCount !== undefined && badgeCount > 0 ? badgeCount : undefined;
	const keys = shortcut && shortcut.length > 0 ? shortcut : undefined;
	const labelled = Boolean(label) || keys !== undefined;
	const shape = labelled
		? `gap-2 text-ink hover:bg-hover data-active:bg-selected ${LABELLED[size]}`
		: `justify-center bg-transparent hover:[--monti-brand-eye:var(--monti-brand-eye-hover)] active:scale-[0.97] ${PILL[size]}`;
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
				<>
					<svg aria-hidden="true" width="0" height="0" className="pointer-events-none absolute">
						<defs>
							<clipPath id={clipId} clipPathUnits="objectBoundingBox">
								<path d={PILL_CLIP_PATH} />
							</clipPath>
						</defs>
					</svg>
					<span
						aria-hidden="true"
						style={{ clipPath: `url(#${clipId})` }}
						className="flex size-full items-center justify-center overflow-hidden bg-brand-eye transition-colors"
					>
						<span className={`flex flex-none items-center justify-center ${pillEyes.scale}`}>
							<MontiMotion variant="eyes" state={state} size={pillEyes.size} />
						</span>
					</span>
				</>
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
					className="absolute -end-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-eye px-1 font-semibold text-on-brand text-type-caption tabular-nums leading-none ring-2 ring-surface-1"
				>
					{count > 99 ? "99+" : count}
					{label ? <span className="sr-only">건 승인 대기</span> : null}
				</span>
			)}
		</button>
	);
}
