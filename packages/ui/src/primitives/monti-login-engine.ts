import { MONTI_FILL } from "./brand.tsx";
import { clamp, lerp, mix, type Point2, ramp } from "./monti-login-data.ts";
import {
	LOGIN_DURATIONS,
	LOGIN_STILL_TIMES,
	type LoginClip,
	type LoginState,
	loginFrame,
	loginState,
	type PartKey,
	type PartsMap,
	toSvgPath,
} from "./monti-login-geometry.ts";

// SVG `<g>` 요소에 공식 Monti Motion 1.14 로그인 인터랙션 루프를 연결한다.

const PART_ORDER: readonly PartKey[] = ["body", "tip", "whiteL", "pupilL", "whiteR", "pupilR"];

const PART_FILL: Record<PartKey, string> = {
	body: MONTI_FILL.body,
	tip: MONTI_FILL.tip,
	whiteL: MONTI_FILL.white,
	pupilL: MONTI_FILL.pupil,
	whiteR: MONTI_FILL.white,
	pupilR: MONTI_FILL.pupil,
};

const NUMERIC_KEYS = [
	"m",
	"spread",
	"sh",
	"tilt",
	"lag",
	"sway",
	"close",
	"peek",
	"sad",
	"x",
	"y",
	"wide",
	"drift",
] as const;

export interface LoginMontiActor {
	cover: (on: boolean) => void;
	peek: (on: boolean) => void;
	lookAt: (clientX: number, clientY: number) => void;
	lookAtRatio: (ratio: number) => void;
	rest: () => void;
	fail: () => void;
	recover: () => void;
	destroy: () => void;
}

function blendParts(from: PartsMap, to: PartsMap, blend: number): PartsMap {
	const out = {} as PartsMap;
	for (const key of PART_ORDER) {
		const src = from[key];
		const dst = to[key];
		out[key] = {
			v: dst.v.map((pt, j) => lerp(src.v[j] ?? pt, pt, blend)),
			i: dst.i.map((pt, j) => lerp(src.i[j] ?? pt, pt, blend)),
			o: dst.o.map((pt, j) => lerp(src.o[j] ?? pt, pt, blend)),
			c: true,
			alpha: mix(src.alpha ?? 1, dst.alpha ?? 1, blend),
		};
	}
	return out;
}

export function attachLoginMonti(group: SVGGElement, reduced: boolean): LoginMontiActor {
	const elements = new Map<PartKey, SVGPathElement>();
	for (const key of PART_ORDER) {
		const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
		el.dataset.id = key;
		el.setAttribute("fill", PART_FILL[key]);
		group.append(el);
		elements.set(key, el);
	}

	const paint = (parts: PartsMap) => {
		for (const key of PART_ORDER) {
			const el = elements.get(key);
			const part = parts[key];
			if (!el) continue;
			el.setAttribute("d", toSvgPath(part));
			el.setAttribute("opacity", String(part.alpha ?? 1));
		}
	};

	let current: LoginClip = "idle";
	let start = performance.now();
	let prior = start;
	let raf = 0;
	let close = false;
	let peeking = false;
	let reading = false;
	let look: Point2 | null = null;
	let p = loginState("idle", 0);
	let from = p;

	const change = (next: LoginClip) => {
		from = p;
		current = next;
		start = performance.now();
	};

	const renderOnce = (now: number) => {
		const dt = clamp((now - prior) / 1000, 0, 0.066);
		prior = now;
		let t = Math.max(0, (now - start) / 1000);
		if (current === "melt" && t >= LOGIN_DURATIONS.melt) {
			change("puddle");
			t = 0;
		}
		if (current !== "idle" && current !== "puddle" && current !== "melt" && t >= LOGIN_DURATIONS[current]) {
			change("idle");
			t = 0;
		}
		const loop = current === "idle" || current === "puddle";
		if (reduced)
			t = loop ? 0 : current === "recover" ? 0 : Math.min(LOGIN_DURATIONS[current] - 0.001, LOGIN_STILL_TIMES[current]);
		const goal = loginState(current, t % LOGIN_DURATIONS[current]);
		if (reduced && current === "recover") Object.assign(goal, loginState("idle", 0));
		if (current === "idle") {
			if (look) {
				goal.x = look[0];
				goal.y = close ? Math.min(1, look[1]) : look[1];
			}
			if (close) {
				goal.close = 1;
				goal.peek = peeking ? 1 : 0;
				goal.sh -= peeking ? 0.034 : 0.063;
				goal.tilt = peeking ? 0.06 : 0;
				goal.sway += peeking ? 20 : 0;
			} else if (reading && look) {
				// 입력칸을 내려다볼 때 몸과 고개도 아래·커서 쪽으로 살짝 숙여 시선 방향을 분명히 한다.
				goal.sh -= 0.04;
				goal.sway += 22 * look[0];
				goal.tilt -= 0.035 * look[0];
			}
		}

		const next: LoginState = { ...goal };
		for (const k of NUMERIC_KEYS) {
			const direct =
				current === "idle" &&
				(k === "close" || k === "peek" || k === "x" || k === "y" || k === "sh" || k === "tilt" || k === "sway");
			next[k] = reduced
				? goal[k]
				: direct
					? mix(p[k], goal[k], 1 - Math.exp(-dt * 19))
					: mix(from[k], goal[k], ramp(t, 0, 0.21));
		}

		if (next.flow && t < 0.22 && !reduced) {
			const parts = blendParts(loginFrame(from), loginFrame(next), ramp(t, 0, 0.22));
			p = next;
			paint(parts);
			return;
		}
		p = next;
		paint(loginFrame(p));
	};

	const tick = (now: number) => {
		renderOnce(now);
		raf = requestAnimationFrame(tick);
	};

	if (reduced) renderOnce(performance.now());
	else raf = requestAnimationFrame(tick);

	const repaintReduced = () => {
		if (reduced) renderOnce(performance.now());
	};

	return {
		cover(on) {
			close = on;
			if (!on) peeking = false;
			repaintReduced();
		},
		peek(on) {
			peeking = on;
			repaintReduced();
		},
		lookAt(clientX, clientY) {
			const ctm = group.getScreenCTM();
			if (!ctm) return;
			const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
			reading = false;
			look = [Math.tanh((pt.x - 558) / 315), Math.tanh((pt.y - 428) / 362)];
			repaintReduced();
		},
		lookAtRatio(ratio) {
			reading = true;
			look = [mix(-0.92, 0.92, clamp(ratio)), 1.35];
			repaintReduced();
		},
		rest() {
			reading = false;
			look = null;
			repaintReduced();
		},
		fail() {
			change("melt");
			repaintReduced();
		},
		recover() {
			if (current === "puddle" || current === "melt") {
				change(reduced ? "idle" : "recover");
				repaintReduced();
			}
		},
		destroy() {
			cancelAnimationFrame(raf);
			group.replaceChildren();
		},
	};
}
