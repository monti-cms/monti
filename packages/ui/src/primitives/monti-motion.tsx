import type { AnimationItem } from "lottie-web";
import { type ReactNode, type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "../lib/utils.ts";
import { type BrandSize, MontiEyes, MontiLogo } from "./brand.tsx";

// Monti 마스코트 움직임(Lottie 10벌: 로고 전체 5 · 베개 눈 5). 상태마다 JSON을 그때그때 불러와 처음 묶음에는 하나도 싣지 않는다.
// 서버 그림 · 불러오는 동안 · 움직임 줄이기(prefers-reduced-motion: reduce)에서는 같은 자리에 멈춘 로고나 눈이 선다.

export type MontiMotionState = "idle" | "working" | "result" | "done" | "problem";

type Variant = "logo" | "eyes";
type Loader = () => Promise<{ default: unknown }>;

/** 되풀이하는 상태(`idle` · `working` · `problem`). `result`와 `done`은 한 번 재생 후 `onComplete`를 부른다. */
const LOOPING: Record<MontiMotionState, boolean> = {
	idle: true,
	working: true,
	result: false,
	done: false,
	problem: true,
};

// 번들러가 파일마다 따로 조각을 만들도록 경로를 글자 그대로 쓴다.
const FILES: Record<Variant, Record<MontiMotionState, Loader>> = {
	logo: {
		idle: () => import("../assets/lottie/monti-idle.json"),
		working: () => import("../assets/lottie/monti-working.json"),
		result: () => import("../assets/lottie/monti-result.json"),
		done: () => import("../assets/lottie/monti-done.json"),
		problem: () => import("../assets/lottie/monti-problem.json"),
	},
	eyes: {
		idle: () => import("../assets/lottie/monti-pillow-eyes-idle.json"),
		working: () => import("../assets/lottie/monti-pillow-eyes-working.json"),
		result: () => import("../assets/lottie/monti-pillow-eyes-result.json"),
		done: () => import("../assets/lottie/monti-pillow-eyes-done.json"),
		problem: () => import("../assets/lottie/monti-pillow-eyes-problem.json"),
	},
};

/** Lottie SVG 렌더러가 255를 곱해 내림(`rgb(245,55,54)` · `rgb(33,35,42)`)하는 경우까지 포함해 몸·눈꺼풀(`#F53836`)과 연필 끝/손(`#22232B`)을 브랜드 토큰으로 치환한다. */
const LOTTIE_PRIMARY =
	"[&_path[fill='rgb(245,56,54)']]:fill-brand-eye [&_path[fill='rgb(245,55,54)']]:fill-brand-eye [&_path[fill='rgb(34,35,43)']]:fill-brand-tip [&_path[fill='rgb(33,35,42)']]:fill-brand-tip";

function bindPrimaryFill(host: HTMLElement) {
	for (const path of host.querySelectorAll(
		'path[fill="rgb(245,56,54)"], path[fill="rgb(245,55,54)"], path[fill="#f53836"], path[fill="#F53836"]',
	)) {
		path.setAttribute("fill", "var(--monti-brand-eye)");
	}
	for (const path of host.querySelectorAll(
		'path[fill="rgb(34,35,43)"], path[fill="rgb(33,35,42)"], path[fill="#22232b"], path[fill="#22232B"]',
	)) {
		path.setAttribute("fill", "var(--monti-brand-tip)");
	}
}
/**
 * 움직임이 서는 틀. 로고 Lottie는 1024 정사각에 로고(너비 890)를 담으므로, 틀을 멈춘 로고 너비의 1024/890배로 잡아
 * 멈춘 로고와 움직이는 로고가 같은 크기로 겹친다. 베개 눈 Lottie는 빨간 베개 바탕까지 720×497(1.45:1) 안에 들어 있다.
 */
const BOX: Record<Variant, Record<BrandSize, string>> = {
	logo: { sm: "size-9.5", md: "size-13.25", lg: "size-23", xl: "size-27", "2xl": "size-68" },
	eyes: {
		sm: "h-5 aspect-[720/497]",
		md: "h-7 aspect-[720/497]",
		lg: "h-12 aspect-[720/497]",
		xl: "h-14 aspect-[720/497]",
		"2xl": "h-36 aspect-[720/497]",
	},
};

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribe = (change: () => void) => {
	const query = window.matchMedia(REDUCE);
	query.addEventListener("change", change);
	return () => query.removeEventListener("change", change);
};

/** 움직임을 줄였는지. 서버와 하이드레이션 첫 그림에서는 아직 모르므로 null이다(멈춘 그림을 그리고 아무것도 알리지 않는다). */
function useReducedMotion(): boolean | null {
	return useSyncExternalStore<boolean | null>(
		subscribe,
		() => window.matchMedia(REDUCE).matches,
		() => null,
	);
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
			if (!loop) complete.current?.();
			return;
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
					bindPrimaryFill(host);
					setDrawn(() => load);
				});
				animation.addEventListener("complete", () => {
					complete.current?.();
				});
			})
			// 불러오지 못하면 멈춘 그림이 그대로 선다.
			.catch(() => {});
		return () => {
			cancelled = true;
			animation?.destroy();
			setDrawn(null);
		};
	}, [container, load, loop, reduced]);

	return reduced === false && drawn === load;
}

export interface MontiMotionProps {
	/** `logo`는 마스코트 전체, `eyes`는 다홍 베개(1.45:1) 위의 두 눈. */
	variant?: "logo" | "eyes";
	state: MontiMotionState;
	size?: BrandSize;
	/** 되풀이 여부. 없으면 상태가 정한다(`idle` · `working` · `problem`만 되풀이). */
	loop?: boolean;
	/** 보조 기술에 읽힐 이름. 없으면 장식으로 보고 숨긴다. */
	label?: string;
	/** 한 번 재생하는 상태(`result` · `done`)가 끝났을 때. 움직임을 줄였으면 곧바로 부른다. */
	onComplete?: () => void;
}

/** 상태에 따라 움직이는 Monti. 불러오기 전과 움직임을 줄였을 때는 멈춘 MontiLogo · MontiEyes가 같은 자리에 선다. */
export function MontiMotion({
	variant = "logo",
	state,
	size = "md",
	loop = LOOPING[state],
	label,
	onComplete,
}: MontiMotionProps) {
	const container = useRef<HTMLSpanElement>(null);
	const drawn = useLottie(container, FILES[variant][state], loop, onComplete);
	return (
		<span
			data-slot="monti-motion"
			data-variant={variant}
			data-state={state}
			role="img"
			aria-label={label}
			aria-hidden={label ? undefined : true}
			className={cn(
				"relative inline-flex flex-none items-center justify-center [&>[data-monti-brand=eyes]]:size-full",
				BOX[variant][size],
			)}
		>
			{drawn ? null : variant === "eyes" ? <MontiEyes size={size} /> : <MontiLogo size={size} />}
			<span ref={container} className={`absolute inset-0 ${LOTTIE_PRIMARY}`} />
		</span>
	);
}

export interface ThinkingIndicatorProps {
	/** 베개 눈 옆 글자(`생각하는 중`). 없으면 화면 읽기 프로그램에만 `생각하는 중`이 읽힌다. */
	label?: ReactNode;
}

/** AI가 답을 만드는 동안의 베개 눈: 28×19 다홍 베개 위에서 작업 중 눈이 움직인다. */
export function ThinkingIndicator({ label }: ThinkingIndicatorProps) {
	const container = useRef<HTMLSpanElement>(null);
	const drawn = useLottie(container, FILES.eyes.working, true, undefined);
	return (
		<output
			data-slot="thinking-indicator"
			className="inline-flex items-center gap-1.5 font-sans text-label text-type-caption"
		>
			<span
				aria-hidden="true"
				className="relative inline-flex h-[19px] w-7 flex-none items-center justify-center [&>[data-monti-brand=eyes]]:size-full"
			>
				{drawn ? null : <MontiEyes size="sm" />}
				<span ref={container} className={`absolute inset-0 ${LOTTIE_PRIMARY}`} />
			</span>
			{label ?? <span className="sr-only">생각하는 중</span>}
		</output>
	);
}
