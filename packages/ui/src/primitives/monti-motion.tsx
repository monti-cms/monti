import type { AnimationItem } from "lottie-web";
import { type ReactNode, type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "../lib/utils.ts";
import { type BrandSize, MontiEyes, MontiLogo } from "./brand.tsx";

// Monti 마스코트 움직임(Lottie 22벌: 로고 전체 11 · 눈만 11). 상태마다 JSON을 그때그때 불러와 처음 묶음에는 하나도 싣지 않는다.
// 서버 그림 · 불러오는 동안 · 움직임 줄이기(prefers-reduced-motion: reduce)에서는 같은 자리에 멈춘 로고나 눈이 선다.

export type MontiMotionState =
	| "idle"
	| "thinking"
	| "writing"
	| "waiting"
	| "blocked"
	| "intro"
	| "ack"
	| "suggestion"
	| "accept"
	| "discard"
	| "published";

type Variant = "logo" | "eyes";
type Loader = () => Promise<{ default: unknown }>;

/** 되풀이하는 상태. 나머지는 한 번 놀고 마지막 장면에 멈춘다. */
const LOOPING: Record<MontiMotionState, boolean> = {
	idle: true,
	thinking: true,
	writing: true,
	waiting: true,
	blocked: true,
	intro: false,
	ack: false,
	suggestion: false,
	accept: false,
	discard: false,
	published: false,
};

// 번들러가 파일마다 따로 조각을 만들도록 경로를 글자 그대로 쓴다.
const FILES: Record<Variant, Record<MontiMotionState, Loader>> = {
	logo: {
		idle: () => import("../assets/lottie/monti-idle.json"),
		thinking: () => import("../assets/lottie/monti-thinking.json"),
		writing: () => import("../assets/lottie/monti-writing.json"),
		waiting: () => import("../assets/lottie/monti-waiting.json"),
		blocked: () => import("../assets/lottie/monti-blocked.json"),
		intro: () => import("../assets/lottie/monti-intro.json"),
		ack: () => import("../assets/lottie/monti-ack.json"),
		suggestion: () => import("../assets/lottie/monti-suggestion.json"),
		accept: () => import("../assets/lottie/monti-accept.json"),
		discard: () => import("../assets/lottie/monti-discard.json"),
		published: () => import("../assets/lottie/monti-published.json"),
	},
	eyes: {
		idle: () => import("../assets/lottie/monti-eyes-idle.json"),
		thinking: () => import("../assets/lottie/monti-eyes-thinking.json"),
		writing: () => import("../assets/lottie/monti-eyes-writing.json"),
		waiting: () => import("../assets/lottie/monti-eyes-waiting.json"),
		blocked: () => import("../assets/lottie/monti-eyes-blocked.json"),
		intro: () => import("../assets/lottie/monti-eyes-intro.json"),
		ack: () => import("../assets/lottie/monti-eyes-ack.json"),
		suggestion: () => import("../assets/lottie/monti-eyes-suggestion.json"),
		accept: () => import("../assets/lottie/monti-eyes-accept.json"),
		discard: () => import("../assets/lottie/monti-eyes-discard.json"),
		published: () => import("../assets/lottie/monti-eyes-published.json"),
	},
};

/** Lottie 원본의 Monti 몸·눈꺼풀(`#F53836`)은 `--monti-brand-eye`, 연필 끝/손(`#22232B`)은 `--monti-brand-tip`(다크 흰색)으로 바꾼다. */
const LOTTIE_PRIMARY = "[&_path[fill='rgb(245,56,54)']]:fill-brand-eye [&_path[fill='rgb(34,35,43)']]:fill-brand-tip";

function bindPrimaryFill(host: HTMLElement) {
	for (const path of host.querySelectorAll('path[fill="rgb(245,56,54)"], path[fill="#f53836"], path[fill="#F53836"]')) {
		path.setAttribute("fill", "var(--monti-brand-eye)");
	}
	for (const path of host.querySelectorAll('path[fill="rgb(34,35,43)"], path[fill="#22232b"], path[fill="#22232B"]')) {
		path.setAttribute("fill", "var(--monti-brand-tip)");
	}
}
/**
 * 움직임이 서는 정사각 틀. 로고 Lottie는 1024 정사각에 로고(너비 890)를 담으므로, 틀을 멈춘 로고 너비의 1024/890배로 잡아
 * 멈춘 로고와 움직이는 로고가 같은 크기로 겹친다. 눈 Lottie는 바탕이 비어 있어 틀이 primary 원을 깐다(MontiEyes와 같은 크기).
 */
const BOX: Record<Variant, Record<BrandSize, string>> = {
	logo: { sm: "size-9.5", md: "size-13.25", lg: "size-23" },
	eyes: { sm: "size-5", md: "size-7", lg: "size-12" },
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
				animation.addEventListener("complete", () => complete.current?.());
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

/**
 * 멈춘 눈. 눈 Lottie는 눈 경로를 원래 크기 그대로 720 정사각에 담고 MontiEyes는 600 정사각에 담으므로,
 * 600/720(83.333%)로 줄여야 움직이는 눈과 같은 크기로 겹친다. 줄어 생긴 테두리는 바깥 틀의 brand-eye 바탕이 메운다.
 */
function StillEyes({ size }: { size: BrandSize }) {
	return (
		<span className="flex scale-[83.333%]">
			<MontiEyes size={size} />
		</span>
	);
}

export interface MontiMotionProps {
	/** `logo`는 마스코트 전체, `eyes`는 다홍 원 위의 두 눈. */
	variant?: "logo" | "eyes";
	state: MontiMotionState;
	size?: BrandSize;
	/** 되풀이 여부. 없으면 상태가 정한다(idle · thinking · writing · waiting · blocked만 되풀이). */
	loop?: boolean;
	/** 보조 기술에 읽힐 이름. 없으면 장식으로 보고 숨긴다. */
	label?: string;
	/** 한 번 노는 상태가 끝났을 때. 움직임을 줄였으면 곧바로 부른다. */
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
				"relative inline-flex flex-none items-center justify-center",
				BOX[variant][size],
				variant === "eyes" && "overflow-hidden rounded-full bg-brand-eye",
			)}
		>
			{drawn ? null : variant === "eyes" ? <StillEyes size={size} /> : <MontiLogo size={size} />}
			<span ref={container} className={`absolute inset-0 ${LOTTIE_PRIMARY}`} />
		</span>
	);
}

export interface ThinkingIndicatorProps {
	/** 알약 옆 글자(`생각하는 중`). 없으면 화면 읽기 프로그램에만 `생각하는 중`이 읽힌다. */
	label?: ReactNode;
}

/** AI가 답을 만드는 동안의 알약: 26×19 다홍 알약 가운데에 28×28 눈이 두리번거린다. */
export function ThinkingIndicator({ label }: ThinkingIndicatorProps) {
	const container = useRef<HTMLSpanElement>(null);
	const drawn = useLottie(container, FILES.eyes.thinking, true, undefined);
	return (
		<output
			data-slot="thinking-indicator"
			className="inline-flex items-center gap-1.5 font-sans text-label text-type-caption"
		>
			{/* 눈 Lottie의 눈꺼풀도 `--monti-primary`로 묶여 있어 사이트가 색을 바꿔도 깜빡임 경계가 생기지 않는다. */}
			<span
				aria-hidden="true"
				className="relative inline-flex h-4.75 w-6.5 flex-none overflow-hidden rounded-full bg-brand-eye"
			>
				<span className="absolute top-1/2 left-1/2 flex size-7 -translate-x-1/2 -translate-y-1/2">
					{drawn ? null : <StillEyes size="md" />}
					<span ref={container} className={`absolute inset-0 ${LOTTIE_PRIMARY}`} />
				</span>
			</span>
			{label ?? <span className="sr-only">생각하는 중</span>}
		</output>
	);
}
