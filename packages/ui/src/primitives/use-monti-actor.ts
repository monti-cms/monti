import { type RefObject, useEffect } from "react";
import {
	aimEye,
	bodyBreathTransform,
	clamp,
	computeSinkFrame,
	createSpring,
	EYES_SPEC,
	f1,
	lidAt,
	lidTransform,
	REST_BODY_PATH,
	REST_TIP_PATH,
	sinkState,
	sqTransform,
	stepSpring,
} from "./monti-rig-math.ts";

export type MontiActorPose = "standing" | "melted" | "melt";
export type MontiActorReaction = "fail" | "melt" | "ok";

export interface MontiActorHandle {
	cover(on: boolean): void;
	peek(on: boolean): void;
	lookAt(x: number, y: number, boost?: number): void;
	lookRest(): void;
	react(kind: MontiActorReaction): void;
	recover(): void;
	reset(): void;
}

export interface MontiRigRefs {
	svg: RefObject<SVGSVGElement | null>;
	rig: RefObject<SVGGElement | null>;
	goo: RefObject<SVGGElement | null>;
	gooBlur: RefObject<SVGFEGaussianBlurElement | null>;
	puddle: RefObject<SVGPathElement | null>;
	body: RefObject<SVGPathElement | null>;
	tip: RefObject<SVGPathElement | null>;
	eyesG: RefObject<SVGGElement | null>;
	eyeL: RefObject<SVGGElement | null>;
	eyeR: RefObject<SVGGElement | null>;
	sqL: RefObject<SVGGElement | null>;
	sqR: RefObject<SVGGElement | null>;
	lidL: RefObject<SVGPathElement | null>;
	lidR: RefObject<SVGPathElement | null>;
	pupilL: RefObject<SVGPathElement | null>;
	pupilR: RefObject<SVGPathElement | null>;
	smileL: RefObject<SVGPathElement | null>;
	smileR: RefObject<SVGPathElement | null>;
}

type Vec2 = { x: number; y: number };
type Pair<T> = [T, T];

const PEEK_LID = 0.55;
export const MELT_GAZE: readonly [Vec2, Vec2] = [
	{ x: -4, y: 22 },
	{ x: -4, y: 22 },
];

/** Monti SVG 리그의 프레임 루프·깜빡임·외부 명령 핸들을 구동한다. */
export function useMontiActor(
	refs: MontiRigRefs,
	ctrlRef: RefObject<MontiActorHandle | null>,
	pendingCallsRef: RefObject<Array<(handle: MontiActorHandle) => void>>,
	pose: MontiActorPose,
	reduced: boolean | null,
	uid: string,
): void {
	useEffect(() => {
		if (reduced === null) return;
		const gooFilterId = `url(#${uid}-goo)`;
		const reactionTimers = new Set<number>();
		const blinkTimers = new Set<number>();
		const schedule = (bucket: Set<number>, fn: () => void, ms: number) => {
			const id = window.setTimeout(() => {
				bucket.delete(id);
				fn();
			}, ms);
			bucket.add(id);
		};
		const clearBucket = (bucket: Set<number>) => {
			for (const id of bucket) window.clearTimeout(id);
			bucket.clear();
		};

		const lidSprings = [createSpring(0, 420, 1), createSpring(0, 420, 1)] as const;
		const smileSpring = createSpring(0, 90, 1);
		const gaze: Pair<Vec2> = [
			{ x: 0, y: 0 },
			{ x: 0, y: 0 },
		];
		let gGoal: Pair<Vec2> = [
			{ x: 0, y: 0 },
			{ x: 0, y: 0 },
		];

		let meltMode: "full" | "stay" = "full";
		let meltT: number | null = null;
		let blinkT: number | null = null;
		let blinkAmp = 1;
		let wince = 0;
		let covering = false;
		let peeking = false;

		const eyeEls = [refs.eyeL.current, refs.eyeR.current] as const;
		const sqEls = [refs.sqL.current, refs.sqR.current] as const;
		const lidEls = [refs.lidL.current, refs.lidR.current] as const;
		const pupilEls = [refs.pupilL.current, refs.pupilR.current] as const;
		const smileEls = [refs.smileL.current, refs.smileR.current] as const;

		const applyGoo = (stdDev: number) => {
			if (stdDev > 0.6) {
				refs.gooBlur.current?.setAttribute("stdDeviation", stdDev.toFixed(1));
				refs.goo.current?.setAttribute("filter", gooFilterId);
			} else {
				refs.goo.current?.removeAttribute("filter");
			}
		};

		const clearMelt = () => {
			applyGoo(0);
			meltT = null;
			refs.body.current?.setAttribute("d", REST_BODY_PATH);
			refs.tip.current?.setAttribute("d", REST_TIP_PATH);
			refs.puddle.current?.setAttribute("d", "");
			for (const el of eyeEls) el?.removeAttribute("transform");
		};

		const renderOnce = (now: number, dt: number) => {
			stepSpring(smileSpring, dt, reduced);
			stepSpring(lidSprings[0], dt, reduced);
			stepSpring(lidSprings[1], dt, reduced);
			refs.rig.current?.setAttribute("transform", bodyBreathTransform(now, reduced));

			if (meltT !== null) {
				const s = sinkState(now - meltT, meltMode);
				if (s === null) {
					clearMelt();
				} else {
					const f = computeSinkFrame(s, now);
					refs.body.current?.setAttribute("d", f.bodyPath);
					refs.tip.current?.setAttribute("d", f.tipPath);
					refs.puddle.current?.setAttribute("d", f.puddlePath);
					eyeEls[0]?.setAttribute("transform", f.eyeTransforms[0]);
					eyeEls[1]?.setAttribute("transform", f.eyeTransforms[1]);
					applyGoo(f.gooStdDev);
				}
			}

			const k = reduced ? 1 : 1 - Math.exp(-dt * 14);
			const b = blinkT !== null ? lidAt(now - blinkT, blinkAmp) : 0;
			if (blinkT !== null && now - blinkT > 366) blinkT = null;
			const sm = clamp(smileSpring.x, 0, 1);

			for (const i of [0, 1] as const) {
				gaze[i].x += (gGoal[i].x - gaze[i].x) * k;
				gaze[i].y += (gGoal[i].y - gaze[i].y) * k;
				pupilEls[i]?.setAttribute("transform", `translate(${f1(gaze[i].x)} ${f1(gaze[i].y)})`);
				const c = clamp(Math.max(lidSprings[i].x, b, wince, sm * 2.2), 0, 1);
				sqEls[i]?.setAttribute("transform", sqTransform(i, c));
				lidEls[i]?.setAttribute("transform", lidTransform(i, c));
				pupilEls[i]?.setAttribute("opacity", c > 0.9 ? "0" : "1");
			}

			if (meltT === null) {
				const fy = 20 * clamp(((gaze[0].y + gaze[1].y) / 2 - 2) / 24, 0, 1);
				const fx = 0.35 * clamp((gaze[0].x + gaze[1].x) / 2, -50, 50);
				for (const el of eyeEls) el?.setAttribute("transform", `translate(${f1(fx)} ${f1(fy)})`);
			}

			const eyeOp = clamp(1 - (sm - 0.45) * 5, 0, 1).toFixed(2);
			const smileOp = clamp((sm - 0.45) * 4, 0, 1).toFixed(2);
			for (const el of eyeEls) el?.setAttribute("opacity", eyeOp);
			for (const el of smileEls) el?.setAttribute("opacity", smileOp);
		};

		const snapIfReduced = () => {
			if (reduced) renderOnce(performance.now(), 0.016);
		};

		const lookRest = () => {
			gGoal = [
				{ x: 0, y: 0 },
				{ x: 0, y: 0 },
			];
			snapIfReduced();
		};

		const startMeltedStay = (alreadyMelted: boolean) => {
			meltMode = "stay";
			wince = 0.5;
			gGoal = [{ ...MELT_GAZE[0] }, { ...MELT_GAZE[1] }];
			const now = performance.now();
			meltT = alreadyMelted || reduced ? now - 1120 : now;
			if (alreadyMelted || reduced) {
				gaze[0] = { ...MELT_GAZE[0] };
				gaze[1] = { ...MELT_GAZE[1] };
			}
		};

		ctrlRef.current = {
			cover(on) {
				covering = on;
				lidSprings[0].g = on ? 1 : 0;
				lidSprings[1].g = on ? (peeking ? PEEK_LID : 1) : 0;
				if (!on) peeking = false;
				snapIfReduced();
			},
			peek(on) {
				peeking = on;
				if (covering) lidSprings[1].g = on ? PEEK_LID : 1;
				snapIfReduced();
			},
			lookAt(x, y, boost = 1) {
				const matrix = refs.eyesG.current?.getScreenCTM();
				if (!matrix) return;
				const q = new DOMPoint(x, y).matrixTransform(matrix.inverse());
				gGoal = [
					aimEye(EYES_SPEC[0], (q.x - EYES_SPEC[0].c[0]) * boost, q.y - EYES_SPEC[0].c[1]),
					aimEye(EYES_SPEC[1], (q.x - EYES_SPEC[1].c[0]) * boost, q.y - EYES_SPEC[1].c[1]),
				];
				snapIfReduced();
			},
			lookRest,
			react(kind) {
				clearBucket(reactionTimers);
				if (kind === "melt") {
					startMeltedStay(false);
					return snapIfReduced();
				}
				if (meltT !== null) clearMelt();
				meltMode = "full";
				if (kind === "fail") {
					if (!reduced) meltT = performance.now();
					wince = 0.5;
					gGoal = [{ ...MELT_GAZE[0] }, { ...MELT_GAZE[1] }];
					schedule(
						reactionTimers,
						() => {
							wince = 0;
							lookRest();
						},
						reduced ? 0 : 2300,
					);
				} else {
					smileSpring.g = 1;
					schedule(
						reactionTimers,
						() => {
							smileSpring.g = 0;
							snapIfReduced();
						},
						reduced ? 1900 : 2150,
					);
				}
				snapIfReduced();
			},
			recover() {
				if (meltMode !== "stay" || meltT === null) return;
				clearBucket(reactionTimers);
				if (pose === "melted") refs.svg.current?.setAttribute("viewBox", "-165 225 1380 620");
				meltMode = "full";
				if (reduced) {
					clearMelt();
					wince = 0;
					return lookRest();
				}
				meltT = performance.now() - 1950;
				schedule(
					reactionTimers,
					() => {
						wince = 0;
						lookRest();
					},
					900,
				);
			},
			reset() {
				clearBucket(reactionTimers);
				if (pose === "melted") refs.svg.current?.setAttribute("viewBox", "-165 225 1380 620");
				meltMode = "full";
				clearMelt();
				wince = 0;
				covering = false;
				peeking = false;
				lidSprings[0].g = 0;
				lidSprings[1].g = 0;
				smileSpring.g = 0;
				lookRest();
			},
		};

		if (pose === "melted") startMeltedStay(true);
		else if (pose === "melt") startMeltedStay(false);
		else clearMelt();

		if (pendingCallsRef.current.length > 0 && ctrlRef.current) {
			const queued = pendingCallsRef.current.splice(0);
			for (const call of queued) call(ctrlRef.current);
		}

		renderOnce(performance.now(), 0.016);
		if (reduced) {
			return () => {
				clearBucket(reactionTimers);
				clearBucket(blinkTimers);
				ctrlRef.current = null;
			};
		}

		let rafId = 0;
		let last = performance.now();
		const tick = (now: number) => {
			const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
			last = now;
			renderOnce(now, dt);
			rafId = window.requestAnimationFrame(tick);
		};
		rafId = window.requestAnimationFrame(tick);

		const runBlink = () => {
			const now = performance.now();
			const held = meltMode === "stay" && meltT !== null && now - meltT > 1500;
			if (lidSprings[0].g < 0.5 && smileSpring.g < 0.5 && ((!wince && meltT === null) || held)) {
				const r = Math.random();
				blinkAmp = r < 0.15 ? 0.55 : 1;
				blinkT = now;
				if (r > 0.92) {
					schedule(
						blinkTimers,
						() => {
							blinkT = performance.now();
							blinkAmp = 1;
						},
						420,
					);
				}
			}
			schedule(blinkTimers, runBlink, 4500 + Math.random() * 4500);
		};
		schedule(blinkTimers, runBlink, 4500 + Math.random() * 4500);

		return () => {
			window.cancelAnimationFrame(rafId);
			clearBucket(reactionTimers);
			clearBucket(blinkTimers);
			ctrlRef.current = null;
		};
	}, [ctrlRef, pendingCallsRef, pose, reduced, refs, uid]);
}
