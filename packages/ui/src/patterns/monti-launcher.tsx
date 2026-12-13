import type { ComponentProps } from "react";
import { Kbd, MontiMotion, type MontiMotionState } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

export interface MontiLauncherProps
	extends Omit<ComponentProps<"button">, "className" | "style" | "children" | "type" | "onClick"> {
	/** 눈의 움직임: 대기 `idle`, 작업 중 `working`, 결과 도착 `result`, 완료 `done`, 문제 `problem`. */
	state?: MontiMotionState;
	/** 배치 방식. `"inline"`은 헤더 안 베개 눈 버튼, `"dock"`은 카드 아래 L0 하단 바에 서는 런처다. */
	placement?: "inline" | "dock";
	/** 눈 옆 글자(`Monti`). 인라인에서 글자·단축키가 없으면 다홍 알약 위에 눈만 서고, 이름은 `ariaLabel`로 읽힌다. */
	label?: string;
	/** 글자가 없을 때 화면 읽기 프로그램에 읽힐 이름. */
	ariaLabel?: string;
	/** 단축키 키캡들(`["⌘", "J"]`). 인라인에서 주면 알약 대신 눈 · 글자 · 키캡이 나란한 모양으로 선다. */
	shortcut?: readonly string[];
	/** 승인을 기다리는 요청 수. 1 이상이면 숫자 배지가 붙는다. */
	badgeCount?: number;
	/** 패널이 열려 있으면 `aria-pressed`로 알린다. */
	active?: boolean;
	/** 높이. sm 28px · md 32px · lg 36px(인라인 전용). */
	size?: "sm" | "md" | "lg";
	onClick?: () => void;
}

/** 베개 눈 단독 버튼 크기(원본 720:497 = 1.45:1 비율 그대로). */
const PILL = { sm: "h-6 aspect-[720/497]", md: "h-7 aspect-[720/497]", lg: "h-[31px] aspect-[720/497]" } as const;
/** 글자가 붙은 모양의 크기. */
const LABELLED = { sm: "h-7 ps-1 pe-2.5", md: "h-8 ps-1.5 pe-3", lg: "h-9 ps-1.5 pe-3.5" } as const;

/**
 * Monti AI 패널을 여닫는 버튼.
 * `placement="dock"`은 카드 아래 L0 유틸 바 우측 끝에 서는 움직이는 베개 눈 런처다.
 */
export function MontiLauncher({
	state = "idle",
	placement = "inline",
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

	if (placement === "dock") {
		const dockLabel = label ?? "Monti";
		return (
			<button
				{...rest}
				type="button"
				data-slot="monti-launcher"
				data-shape="dock"
				data-active={active || undefined}
				aria-pressed={active}
				onClick={onClick}
				className={`inline-flex h-7 flex-none cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent px-2 font-sans font-semibold text-label text-type-label outline-none transition-[background-color,color,transform] duration-150 ease-out hover:bg-hover hover:text-ink active:scale-[0.97] data-active:bg-primary-soft data-active:text-ink motion-reduce:transition-none ${focusRing}`}
			>
				<MontiMotion variant="eyes" state={state} size="sm" />
				<span className="whitespace-nowrap">{dockLabel}</span>
				{count === undefined ? null : (
					<span
						data-slot="monti-launcher-badge"
						className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-bold text-on-primary text-type-caption tabular-nums leading-none"
					>
						{count > 99 ? "99+" : count}
						<span className="sr-only">건 승인 대기</span>
					</span>
				)}
			</button>
		);
	}

	const keys = shortcut && shortcut.length > 0 ? shortcut : undefined;
	const labelled = Boolean(label) || keys !== undefined;
	const shape = labelled
		? `gap-2 rounded-lg text-ink hover:bg-hover data-active:bg-primary-soft ${LABELLED[size]}`
		: `justify-center rounded-full bg-transparent hover:[--monti-brand-eye:var(--monti-brand-eye-hover)] active:scale-[0.97] ${PILL[size]}`;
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
			className={`relative inline-flex flex-none cursor-pointer items-center border-0 p-0 font-sans font-semibold text-type-control outline-none transition-[background-color,filter,scale] ${shape} ${focusRing}`}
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
