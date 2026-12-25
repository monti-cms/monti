import { EYES_STILLS, EYES_VIEWBOX, FULL_FRAMES, FULL_STILLS, type MontiStillPart } from "./monti-stills.ts";

// Monti 공식 마스코트. 경로는 Monti 모션 묶음의 멈춘 그림 그대로이고, 몸·배지 바탕은 `--monti-brand`,
// 손끝과 손끝이 그은 선은 `--monti-brand-tip`을 따라 사이트 커스텀 색과 함께 바뀐다.

export type BrandSize = "sm" | "md" | "lg" | "xl" | "2xl";
export type MontiFullState = keyof typeof FULL_STILLS;
export type MontiEyesState = keyof typeof EYES_STILLS;

/** 높이(px). 전신은 평소(idle) 자세의 몸 높이, 눈 배지는 배지 높이다. xl(56px)은 빈 화면, 2xl(145px)은 큰 빈 화면. */
const BRAND_HEIGHTS = { sm: 20, md: 28, lg: 48, xl: 56, "2xl": 145 } as const;

/** 평소 자세의 몸 높이(그림판 단위). 전신은 이 높이가 크기 높이와 같아지는 배율로 그린다. */
const BODY_HEIGHT = 540;

/**
 * 전신이 잡는 자리(px). 상태마다 움직임 전체가 지나가는 범위(`FULL_FRAMES`)만큼이라 녹은 웅덩이는 넓고 낮다.
 * 모든 상태의 틀 아래 끝이 발 아래 선에 맞춰져 있어, 어느 자세든 아래 글과의 사이가 같다(쓱쓱만 그은 선만큼 더 내려간다).
 */
export function fullBox(state: MontiFullState, size: BrandSize) {
	const [, , w, h] = FULL_FRAMES[state];
	const scale = BRAND_HEIGHTS[size] / BODY_HEIGHT;
	return { width: Math.round(w * scale * 10) / 10, height: Math.round(h * scale * 10) / 10 };
}

export const MONTI_FILL: Record<MontiStillPart[0], string> = {
	body: "var(--monti-brand)",
	tip: "var(--monti-brand-tip)",
	line: "none",
	white: "#FFFEFA",
	pupil: "#212223",
};

function Parts({ parts }: { parts: readonly MontiStillPart[] }) {
	return parts.map(([role, d]) =>
		role === "line" ? (
			<path key={d} d={d} fill="none" stroke="var(--monti-brand-tip)" strokeWidth={14} strokeLinecap="round" />
		) : (
			<path key={d} d={d} fill={MONTI_FILL[role]} />
		),
	);
}

export interface MontiLogoProps {
	size?: BrandSize;
	/** 자세. 기본은 평소(idle). */
	state?: MontiFullState;
	/** 보조 기술에 읽힐 이름. 없으면 장식으로 보고 숨긴다. */
	label?: string;
}

/** Monti 전신. 크기는 평소 자세의 몸 높이이고, 자리는 그 상태의 움직임 범위만큼이다. */
export function MontiLogo({ size = "md", state = "idle", label }: MontiLogoProps) {
	const { width, height } = fullBox(state, size);
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox={FULL_FRAMES[state].join(" ")}
			width={width}
			height={height}
			role={label ? "img" : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
			data-monti-brand="logo"
		>
			{label ? <title>{label}</title> : null}
			<Parts parts={FULL_STILLS[state]} />
		</svg>
	);
}

export interface MontiEyesProps {
	size?: BrandSize;
	/** 표정. 기본은 평소(idle). */
	state?: MontiEyesState;
	label?: string;
}

const [, , EYES_W, EYES_H] = EYES_VIEWBOX.split(" ").map(Number) as [number, number, number, number];

/** 빨간 배지 위의 Monti 두 눈. 런처 · 사이드바 · `생각하는 중`에 쓴다. 그림판은 Lottie 눈 배지와 정확히 겹친다. */
export function MontiEyes({ size = "md", state = "idle", label }: MontiEyesProps) {
	const height = BRAND_HEIGHTS[size];
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox={EYES_VIEWBOX}
			width={Math.round(((height * EYES_W) / EYES_H) * 10) / 10}
			height={height}
			role={label ? "img" : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
			data-monti-brand="eyes"
			className="flex-none"
		>
			{label ? <title>{label}</title> : null}
			<Parts parts={EYES_STILLS[state]} />
		</svg>
	);
}
