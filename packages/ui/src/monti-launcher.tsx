import { Kbd, MontiMotion, type MontiMotionState } from "@monti-cms/shared-ui";
import { focusRing } from "./lib/focus-ring.ts";

export interface MontiLauncherProps {
	/** 눈의 움직임: 쉬는 중 `idle`, 답을 만드는 중 `thinking`, 승인을 기다리는 중 `waiting` 등. */
	state?: MontiMotionState;
	/** 눈 옆 글자(`Monti`). 없으면 눈만 있는 둥근 버튼이고, 이름은 `ariaLabel`로 읽힌다. */
	label?: string;
	/** 글자가 없을 때 화면 읽기 프로그램에 읽힐 이름. */
	ariaLabel?: string;
	/** 단축키 키캡들(`["⌘", "J"]`). */
	shortcut?: readonly string[];
	/** 승인을 기다리는 요청 수. 1 이상이면 다홍 숫자 점이 붙는다. */
	badgeCount?: number;
	/** 패널이 열려 있으면 눌린 모양(`aria-pressed`)으로 선다. */
	active?: boolean;
	/** 높이. sm 28px(편집 화면 맨 위 줄의 sm 버튼들 곁) · md 32px. */
	size?: "sm" | "md";
	onClick?: () => void;
}

const SIZE = {
	sm: { labelled: "h-7 ps-1 pe-2.5", round: "h-7 w-7 justify-center" },
	md: { labelled: "h-8 ps-1.5 pe-3", round: "h-8 w-8 justify-center" },
} as const;

/**
 * Monti AI 패널을 여닫는 버튼. 편집 화면 맨 위 줄 · 사이드바 · 떠 있는 자리 어디에나 곁의 버튼과 같은 높이로 선다.
 * 앞에 움직이는 Monti 눈, 뒤로 글자 · 단축키, 오른쪽 위에 기다리는 승인 수가 붙는다.
 */
export function MontiLauncher({
	state = "idle",
	label,
	ariaLabel = "Monti AI",
	shortcut,
	badgeCount,
	active = false,
	size = "md",
	onClick,
}: MontiLauncherProps) {
	const count = badgeCount !== undefined && badgeCount > 0 ? badgeCount : undefined;
	return (
		<button
			type="button"
			data-slot="monti-launcher"
			data-active={active || undefined}
			aria-pressed={active}
			aria-label={label ? undefined : count === undefined ? ariaLabel : `${ariaLabel}, ${count}건 승인 대기`}
			onClick={onClick}
			className={`relative inline-flex flex-none cursor-pointer items-center gap-2 rounded-full font-sans font-semibold text-ink text-type-control outline-none transition-colors hover:bg-hover data-active:bg-selected ${label ? SIZE[size].labelled : SIZE[size].round} ${focusRing}`}
		>
			<MontiMotion variant="eyes" state={state} size="sm" />
			{label ? <span className="whitespace-nowrap">{label}</span> : null}
			{shortcut && shortcut.length > 0 ? (
				<span data-slot="monti-launcher-shortcut" className="flex items-center gap-0.5">
					{shortcut.map((key) => (
						<Kbd key={key}>{key}</Kbd>
					))}
				</span>
			) : null}
			{count === undefined ? null : (
				<span
					data-slot="monti-launcher-badge"
					className="absolute -end-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-semibold text-on-primary text-type-caption tabular-nums leading-none"
				>
					{count > 99 ? "99+" : count}
					{label ? <span className="sr-only">건 승인 대기</span> : null}
				</span>
			)}
		</button>
	);
}
