import type { AnimationItem } from "lottie-web";
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useUiMessages } from "../lib/i18n.tsx";
import { useReducedMotion } from "../lib/use-reduced-motion.ts";
import { cn } from "../lib/utils.ts";
import { type BrandSize, fullBox, MontiEyes, type MontiEyesState, type MontiFullState, MontiLogo } from "./brand.tsx";
import { FULL_FRAMES, FULL_VIEWBOX } from "./monti-stills.ts";

// Monti 마스코트 움직임(Lottie 14벌: 전신 9 · 눈 배지 5). 상태마다 JSON을 그때그때 불러와 처음 묶음에는 하나도 싣지 않는다.
// 서버 그림 · 불러오는 동안 · 움직임 줄이기(prefers-reduced-motion: reduce)에서는 같은 자리에 그 상태의 멈춘 그림이 선다.

/** 전신 상태. 평소 · 쓱쓱 · 새 결과 · 완료 · 문제, 그리고 빈 목록 · 두리번(검색 결과 없음) · 헤롱헤롱(없는 글) · 녹은 웅덩이(준비 중). */
export type MontiMotionState = MontiFullState;

type Loader = () => Promise<{ default: unknown }>;

/** 한 번만 노는 상태(`result` · `done`)는 끝나면 `onComplete`를 부른다. 나머지는 되풀이한다. */
const LOOPING: Record<MontiFullState, boolean> = {
	idle: true,
	working: true,
	result: false,
	done: false,
	problem: true,
	empty: true,
	search: true,
	dizzy: true,
	puddle: true,
};

// 번들러가 파일마다 따로 조각을 만들도록 경로를 글자 그대로 쓴다.
const FULL_FILES: Record<MontiFullState, Loader> = {
	idle: () => import("../assets/lottie/monti-idle.json"),
	working: () => import("../assets/lottie/monti-working.json"),
	result: () => import("../assets/lottie/monti-result.json"),
	done: () => import("../assets/lottie/monti-done.json"),
	problem: () => import("../assets/lottie/monti-problem.json"),
	empty: () => import("../assets/lottie/monti-empty.json"),
	search: () => import("../assets/lottie/monti-search.json"),
	dizzy: () => import("../assets/lottie/monti-dizzy.json"),
	puddle: () => import("../assets/lottie/monti-puddle.json"),
};
const EYES_FILES: Record<MontiEyesState, Loader> = {
	idle: () => import("../assets/lottie/monti-eyes-idle.json"),
	working: () => import("../assets/lottie/monti-eyes-working.json"),
	result: () => import("../assets/lottie/monti-eyes-result.json"),
	done: () => import("../assets/lottie/monti-eyes-done.json"),
	problem: () => import("../assets/lottie/monti-eyes-problem.json"),
};

/**
 * Lottie SVG 렌더러가 255를 곱해 내림(`rgb(245,55,54)` · `rgb(33,35,42)`)하는 경우까지 포함해 몸(`#F53836`)을 `--monti-brand`로,
 * 손끝과 쓱쓱이 그은 선(`#22232B`, 선은 stroke)을 `--monti-brand-tip`으로 바꾼다.
 */
const LOTTIE_PRIMARY =
	"[&_path[fill='rgb(245,56,54)']]:fill-brand [&_path[fill='rgb(245,55,54)']]:fill-brand [&_path[fill='rgb(34,35,43)']]:fill-brand-tip [&_path[fill='rgb(33,35,42)']]:fill-brand-tip [&_path[stroke='rgb(34,35,43)']]:stroke-brand-tip [&_path[stroke='rgb(33,35,42)']]:stroke-brand-tip";

const BODY = ["rgb(245,56,54)", "rgb(245,55,54)", "#f53836", "#F53836"];
const TIP = ["rgb(34,35,43)", "rgb(33,35,42)", "#22232b", "#22232B"];

/** 처음 그려진 조각의 색 속성도 바꾼다. 쓱쓱의 선처럼 나중에 색이 붙는 조각은 `LOTTIE_PRIMARY`가 맡는다. */
function bindPrimaryColors(host: HTMLElement) {
	for (const attr of ["fill", "stroke"] as const) {
		for (const [colors, token] of [
			[BODY, "var(--monti-brand)"],
			[TIP, "var(--monti-brand-tip)"],
		] as const) {
			for (const path of host.querySelectorAll(colors.map((c) => `path[${attr}="${c}"]`).join(", "))) {
				path.setAttribute(attr, token);
			}
		}
	}
}

/** 눈 배지 틀. 배지 그림판(780 × 538) 비율이고 Lottie 캔버스와 같은 자리다. 전신 틀은 상태마다 `fullBox`가 정한다. */
const EYES_BOX: Record<BrandSize, string> = {
	sm: "h-5 aspect-[780/538]",
	md: "h-7 aspect-[780/538]",
	lg: "h-12 aspect-[780/538]",
	xl: "h-14 aspect-[780/538]",
	"2xl": "h-36 aspect-[780/538]",
};

/** 전신 Lottie 캔버스(전신 그림판 전체)를 그 상태의 틀 기준으로 놓는 자리. 캔버스는 틀보다 크고, 틀 밖은 비어 있어 잘라 낸다. */
function fullCanvas(state: MontiFullState): CSSProperties {
	const [vx, vy, size] = FULL_VIEWBOX.split(" ").map(Number) as [number, number, number];
	const [x, y, w, h] = FULL_FRAMES[state];
	const pct = (n: number) => `${Math.round(n * 100000) / 1000}%`;
	return { left: pct((vx - x) / w), top: pct((vy - y) / h), width: pct(size / w), height: pct(size / h) };
}

/**
 * `container`에 Lottie를 붙여 놀린다. 첫 장면이 그려지면 true를 돌려준다.
 * 움직임을 줄였으면 붙이지 않고, 한 번 노는 상태는 곧바로 끝난 것으로 알린다(기다리는 쪽이 멈추지 않게).
 */
function useLottie(
	container: RefObject<HTMLSpanElement | null>,
	load: Loader,
	loop: boolean,
	onComplete: (() => void) | undefined,
): boolean {
	const reduced = useReducedMotion();
	const [drawn, setDrawn] = useState<Loader | null>(null);
	const complete = useRef(onComplete);
	useEffect(() => {
		complete.current = onComplete;
	});

	useEffect(() => {
		if (reduced === null) return;
		if (reduced) {
			// 움직이지 않으니 바로 끝난 것으로 알린다. 다음 차례로 미뤄, 효과가 다시 돌 때(개발 모드의 두 번 실행) 두 번 부르지 않는다.
			if (loop) return;
			const timer = setTimeout(() => complete.current?.(), 0);
			return () => clearTimeout(timer);
		}
		const host = container.current;
		if (!host) return;
		let cancelled = false;
		let animation: AnimationItem | undefined;
		Promise.all([import("lottie-web/build/player/lottie_light"), load()])
			.then(([player, data]) => {
				if (cancelled) return;
				animation = player.default.loadAnimation({
					container: host,
					renderer: "svg",
					loop,
					autoplay: true,
					// lottie-web이 받은 데이터를 고쳐 쓰므로, 모듈에 하나뿐인 원본 대신 사본을 준다.
					animationData: structuredClone(data.default),
				});
				animation.addEventListener("DOMLoaded", () => {
					bindPrimaryColors(host);
					setDrawn(() => load);
				});
				animation.addEventListener("complete", () => {
					complete.current?.();
				});
			})
			// 불러오지 못하면 멈춘 그림이 그대로 서고, 한 번만 노는 상태는 끝난 것으로 알린다(기다리는 쪽이 멈추지 않게).
			.catch(() => {
				if (!cancelled && !loop) complete.current?.();
			});
		return () => {
			cancelled = true;
			animation?.destroy();
			setDrawn(null);
		};
	}, [container, load, loop, reduced]);

	return reduced === false && drawn === load;
}

type MontiMotionCommon = {
	size?: BrandSize;
	/** 되풀이 여부. 없으면 상태가 정한다(`result` · `done`만 한 번). */
	loop?: boolean;
	/** 보조 기술에 읽힐 이름. 없으면 장식으로 보고 숨긴다. */
	label?: string;
	/** 한 번 재생하는 상태(`result` · `done`)가 끝났을 때. 움직임을 줄였으면 곧바로 부른다. */
	onComplete?: () => void;
};

export type MontiMotionProps = MontiMotionCommon &
	(
		| {
				/** `logo`는 마스코트 전신. */
				variant?: "logo";
				state: MontiFullState;
		  }
		| {
				/** `eyes`는 빨간 배지 위의 두 눈(평소 · 쓱쓱 · 새 결과 · 완료 · 문제). */
				variant: "eyes";
				state: MontiEyesState;
		  }
	);

/** 상태에 따라 움직이는 Monti. 불러오기 전과 움직임을 줄였을 때는 그 상태의 멈춘 그림이 같은 자리에 선다. */
export function MontiMotion({ variant = "logo", state, size = "md", loop, label, onComplete }: MontiMotionProps) {
	const container = useRef<HTMLSpanElement>(null);
	const eyes = variant === "eyes";
	const load = eyes ? EYES_FILES[state as MontiEyesState] : FULL_FILES[state];
	const drawn = useLottie(container, load, loop ?? LOOPING[state], onComplete);
	return (
		<span
			data-slot="monti-motion"
			data-variant={variant}
			data-state={state}
			role="img"
			aria-label={label}
			aria-hidden={label ? undefined : true}
			className={cn(
				"relative inline-flex flex-none items-center justify-center overflow-hidden [&>[data-monti-brand]]:size-full",
				eyes && EYES_BOX[size],
			)}
			style={eyes ? undefined : fullBox(state, size)}
		>
			{drawn ? null : eyes ? (
				<MontiEyes size={size} state={state as MontiEyesState} />
			) : (
				<MontiLogo size={size} state={state} />
			)}
			<span
				ref={container}
				className={`absolute ${eyes ? "inset-0" : ""} ${LOTTIE_PRIMARY}`}
				style={eyes ? undefined : fullCanvas(state)}
			/>
		</span>
	);
}

export interface ThinkingIndicatorProps {
	/** 눈 배지 옆 글자(`생각하는 중`). 없으면 화면 읽기 프로그램에만 `생각하는 중`이 읽힌다. */
	label?: ReactNode;
}

/**
 * AI가 일하는 동안의 칩: 회색 면 위에 28×19 눈 배지가 움직이고 옆에 지금 하는 일을 쓴다.
 * 한 대화에 하나만 선다: 아직 한 일이 없으면 `생각하는 중`으로, 일을 시작하면 그 일의 줄(TraceLine `running`)로 같은 자리에서 바뀐다.
 */
export function ThinkingIndicator({ label }: ThinkingIndicatorProps) {
	const uiText = useUiMessages();
	const container = useRef<HTMLSpanElement>(null);
	const drawn = useLottie(container, EYES_FILES.working, true, undefined);
	return (
		<output
			data-slot="thinking-indicator"
			className={`inline-flex w-fit min-w-0 max-w-full items-center gap-2 rounded-control bg-fill py-1 ps-2 font-sans text-ink text-type-caption ${label ? "pe-2.5" : "pe-2"}`}
		>
			<span
				aria-hidden="true"
				className="relative inline-flex h-[19px] w-7 flex-none items-center justify-center [&>[data-monti-brand=eyes]]:size-full"
			>
				{drawn ? null : <MontiEyes size="sm" state="working" />}
				<span ref={container} className={`absolute inset-0 ${LOTTIE_PRIMARY}`} />
			</span>
			{label ?? <span className="sr-only">{uiText.thinking}</span>}
		</output>
	);
}
