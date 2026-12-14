import { type Ref, useId, useImperativeHandle, useMemo, useRef } from "react";
import { useReducedMotion } from "../lib/use-reduced-motion.ts";
import type { BrandSize } from "./brand.tsx";
import { MELT_GAZE, type MontiActorHandle, type MontiActorPose, type MontiRigRefs } from "./monti-actor-types.ts";
import {
	computeSinkFrame,
	f1,
	holdState,
	lidTransform,
	REST_BODY_PATH,
	REST_TIP_PATH,
	type SinkFrame,
	sqTransform,
} from "./monti-rig-math.ts";
import { useMontiActor } from "./use-monti-actor.ts";

export type { MontiActorHandle, MontiActorPose, MontiActorReaction } from "./monti-actor-types.ts";

export interface MontiActorProps {
	/** 기본 자세. `standing`은 로그인 등 상호작용용, `melted`는 빈 화면용 녹은 루프, `melt`는 녹아내린 뒤 유지. */
	pose?: MontiActorPose;
	size?: BrandSize;
	/** 보조 기술에 읽힐 이름. 없으면 장식으로 보고 숨긴다. */
	label?: string;
	ref?: Ref<MontiActorHandle>;
}

const EYE_L_PATH =
	"m430.5 267.8c-81.92 0-117.8 45.95-117.8 99.46 0 31.36 4.736 64 13.18 84.1 10.88 25.22 34.94 34.56 64.9 34.56 15.62 0 34.3-2.176 51.46-5.248 51.33-9.6 69.12-33.92 69.12-73.6 0-26.11-1.792-55.42-6.784-78.85-8.704-41.34-31.74-60.42-74.11-60.42z";
const EYE_R_PATH =
	"m687 284.9c-65.41 0-96 31.87-103.4 93.7-2.176 17.92-3.2 35.97-3.2 50.43 0 39.81 12.29 58.62 43.01 66.18 15.62 3.584 33.28 4.608 50.18 4.608 23.81 0 44.93-2.432 60.42-7.552 27.14-9.216 38.66-27.01 44.42-53.89 4.352-21.76 6.016-47.49 6.016-68.35 0-57.86-27.26-85.12-97.41-85.12z";
const PUPIL_L_PATH =
	"m376.6 370.2c-27.14 0-46.85 20.86-46.85 48.26 0 34.82 20.61 57.6 46.59 57.6 27.65 0 48.13-22.02 48.13-52.61 0-30.21-21.76-53.25-47.87-53.25z";
const PUPIL_R_PATH =
	"m639.7 379.5c-28.42 0-47.62 22.66-47.62 55.55 0 35.97 19.33 55.3 45.95 55.3 26.88 0 50.43-25.22 50.43-58.88 0-30.72-21.76-51.97-48.77-51.97z";

// 녹은 자세는 보이는 웅덩이 중심(x=525)이 뷰박스 정중앙에 오도록 좌우를 맞춰 빈 화면 제목 바로 위에 균형 있게 놓인다.
const VIEWBOX: Record<MontiActorPose, { box: string; ratio: number }> = {
	standing: { box: "-20 200 1010 620", ratio: 1010 / 620 },
	melted: { box: "-165 390 1380 455", ratio: 1380 / 455 },
	melt: { box: "-165 225 1380 620", ratio: 1380 / 620 },
};

const WIDTHS: Record<"standing" | "melted", Record<BrandSize, number>> = {
	standing: { sm: 38, md: 54, lg: 96, xl: 128, "2xl": 230 },
	melted: { sm: 72, md: 106, lg: 184, xl: 236, "2xl": 296 },
};

/**
 * 실시간 입력 반응(시선 추적·눈 가리기·엿보기·실패 녹아내림)과 빈 화면용 녹은 루프를 그리는 Monti SVG 리그.
 * 몸·웅덩이·눈꺼풀은 `--monti-brand-eye`, 연필 끝은 `--monti-brand-tip` 토큰을 따른다.
 */
export function MontiActor({ pose = "standing", size = "lg", label, ref }: MontiActorProps) {
	const uid = useId().replaceAll(":", "");
	const reduced = useReducedMotion();

	const svg = useRef<SVGSVGElement>(null);
	const rig = useRef<SVGGElement>(null);
	const goo = useRef<SVGGElement>(null);
	const gooBlur = useRef<SVGFEGaussianBlurElement>(null);
	const puddle = useRef<SVGPathElement>(null);
	const body = useRef<SVGPathElement>(null);
	const tip = useRef<SVGPathElement>(null);
	const eyesG = useRef<SVGGElement>(null);
	const eyeL = useRef<SVGGElement>(null);
	const eyeR = useRef<SVGGElement>(null);
	const sqL = useRef<SVGGElement>(null);
	const sqR = useRef<SVGGElement>(null);
	const lidL = useRef<SVGPathElement>(null);
	const lidR = useRef<SVGPathElement>(null);
	const pupilL = useRef<SVGPathElement>(null);
	const pupilR = useRef<SVGPathElement>(null);
	const smileL = useRef<SVGPathElement>(null);
	const smileR = useRef<SVGPathElement>(null);

	const refs: MontiRigRefs = useMemo(
		() => ({
			svg,
			rig,
			goo,
			gooBlur,
			puddle,
			body,
			tip,
			eyesG,
			eyeL,
			eyeR,
			sqL,
			sqR,
			lidL,
			lidR,
			pupilL,
			pupilR,
			smileL,
			smileR,
		}),
		[],
	);
	const ctrlRef = useRef<MontiActorHandle | null>(null);
	const pendingCallsRef = useRef<Array<(handle: MontiActorHandle) => void>>([]);
	const initialSink: SinkFrame | null = useMemo(
		() => (pose === "melted" ? computeSinkFrame(holdState(0), 0) : null),
		[pose],
	);

	useImperativeHandle(ref, () => {
		const dispatch = (fn: (handle: MontiActorHandle) => void) => {
			if (ctrlRef.current) fn(ctrlRef.current);
			else pendingCallsRef.current.push(fn);
		};
		return {
			cover: (on) => dispatch((h) => h.cover(on)),
			peek: (on) => dispatch((h) => h.peek(on)),
			lookAt: (x, y, boost) => dispatch((h) => h.lookAt(x, y, boost)),
			lookRest: () => dispatch((h) => h.lookRest()),
			react: (kind) => dispatch((h) => h.react(kind)),
			recover: () => dispatch((h) => h.recover()),
			reset: () => dispatch((h) => h.reset()),
		};
	}, []);

	useMontiActor(refs, ctrlRef, pendingCallsRef, pose, reduced, uid);

	const vb = VIEWBOX[pose];
	const width = WIDTHS[pose === "standing" ? "standing" : "melted"][size];
	const height = Math.round((width / vb.ratio) * 10) / 10;
	const initC = pose === "melted" ? 0.5 : 0;
	const initPupil = pose === "melted" ? `translate(${f1(MELT_GAZE[0].x)} ${f1(MELT_GAZE[0].y)})` : undefined;

	return (
		<svg
			ref={svg}
			xmlns="http://www.w3.org/2000/svg"
			viewBox={vb.box}
			width={width}
			height={height}
			role={label ? "img" : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
			data-monti-brand="actor"
			data-pose={pose}
			className={pose === "standing" ? "h-auto max-w-full overflow-visible" : "h-auto max-w-full"}
		>
			{label ? <title>{label}</title> : null}
			<defs>
				<clipPath id={`${uid}-cl`}>
					<path d={EYE_L_PATH} />
				</clipPath>
				<clipPath id={`${uid}-cr`}>
					<path d={EYE_R_PATH} />
				</clipPath>
				<clipPath id={`${uid}-clb`}>
					<path d={EYE_L_PATH} transform="translate(412 377) scale(1.08) translate(-412 -377)" />
				</clipPath>
				<clipPath id={`${uid}-crb`}>
					<path d={EYE_R_PATH} transform="translate(682 392.5) scale(1.08) translate(-682 -392.5)" />
				</clipPath>
				<filter id={`${uid}-goo`} x="-25%" y="-40%" width="150%" height="180%" colorInterpolationFilters="sRGB">
					<feGaussianBlur
						ref={gooBlur}
						in="SourceGraphic"
						stdDeviation={initialSink ? initialSink.gooStdDev.toFixed(1) : "0"}
					/>
					<feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 24 -11" />
				</filter>
			</defs>
			<g ref={rig}>
				<g ref={goo} filter={initialSink ? `url(#${uid}-goo)` : undefined}>
					<path ref={puddle} fill="var(--monti-brand-eye)" d={initialSink ? initialSink.puddlePath : ""} />
					<path ref={body} fill="var(--monti-brand-eye)" d={initialSink ? initialSink.bodyPath : REST_BODY_PATH} />
				</g>
				<g ref={eyesG} transform="translate(0 41)">
					<g ref={eyeL} transform={initialSink ? initialSink.eyeTransforms[0] : undefined}>
						<g ref={sqL} transform={initC > 0 ? sqTransform(0, initC) : undefined}>
							<path d={EYE_L_PATH} fill="#FBFBFB" />
							<g clipPath={`url(#${uid}-cl)`}>
								<path ref={pupilL} d={PUPIL_L_PATH} fill="#212223" transform={initPupil} />
							</g>
							<g clipPath={`url(#${uid}-clb)`}>
								<path
									ref={lidL}
									d="M243 44H581V384C527.0 536 297.0 536 243 384Z"
									fill="var(--monti-brand-eye)"
									transform={lidTransform(0, initC)}
								/>
							</g>
						</g>
					</g>
					<g ref={eyeR} transform={initialSink ? initialSink.eyeTransforms[1] : undefined}>
						<g ref={sqR} transform={initC > 0 ? sqTransform(1, initC) : undefined}>
							<path d={EYE_R_PATH} fill="#FBFBFB" />
							<g clipPath={`url(#${uid}-cr)`}>
								<path ref={pupilR} d={PUPIL_R_PATH} fill="#212223" transform={initPupil} />
							</g>
							<g clipPath={`url(#${uid}-crb)`}>
								<path
									ref={lidR}
									d="M510 58H854V398C797.0 550 567.0 550 510 398Z"
									fill="var(--monti-brand-eye)"
									transform={lidTransform(1, initC)}
								/>
							</g>
						</g>
					</g>
					<path
						ref={smileL}
						d="M350 422Q412 330 474 422"
						fill="none"
						stroke="#FBFBFB"
						strokeWidth="34"
						strokeLinecap="round"
						opacity="0"
					/>
					<path
						ref={smileR}
						d="M620 437Q682 345 744 437"
						fill="none"
						stroke="#FBFBFB"
						strokeWidth="34"
						strokeLinecap="round"
						opacity="0"
					/>
				</g>
				<path ref={tip} fill="var(--monti-brand-tip)" d={initialSink ? initialSink.tipPath : REST_TIP_PATH} />
			</g>
		</svg>
	);
}
