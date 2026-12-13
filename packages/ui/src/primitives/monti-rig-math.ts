// Monti 인터랙티브·녹아내림 SVG 리그의 순수 기하·물리 계산. DOM/React 의존이 없다.

import { type BezierNode, BODY_CONTOUR, type Point, TIP_CONTOUR } from "./monti-rig-geom.ts";

interface Spring {
	x: number;
	v: number;
	g: number;
	k: number;
	z: number;
}

interface SinkState {
	c: number;
	g: number;
	h?: number;
	cl?: number;
	bw?: number;
	bl?: number;
	ba?: number;
}

export interface SinkFrame {
	bodyPath: string;
	tipPath: string;
	puddlePath: string;
	eyeTransforms: readonly [string, string];
	gooStdDev: number;
}

const FLOOR_Y = 787;
const HOLD_PERIOD_MS = 2 * Math.PI * 420;
const H0 = 210;
const TB = 74;
const SCX = 560;
const LT = 80;
const PV = 0.6;

export const EYES_SPEC = [
	{ c: [412, 377] as Point, o: [-35, 46] as Point, r: [44, 48] as Point, sq: [412, 411.9] as Point, lidTravel: 266 },
	{
		c: [682, 392.5] as Point,
		o: [-42, 42.5] as Point,
		r: [46, 44] as Point,
		sq: [682, 426.9] as Point,
		lidTravel: 263,
	},
] as const;

const EYE_ANCHORS: readonly [Point, Point] = [
	[412, 452.9],
	[682, 467.9],
];

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const f1 = (v: number) => v.toFixed(1);
const ptStr = (x: number, y: number) => `${f1(x)} ${f1(y)}`;
const smoothstep = (x: number) => {
	const t = clamp(x, 0, 1);
	return t * t * (3 - 2 * t);
};
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;
const roundLip = (x: number) => (x >= 1 ? 1 : x <= 0 ? 0 : Math.sqrt(1 - (1 - x) ** 2));

function buildContourPath(contour: readonly BezierNode[], map: (p: Point) => Point): string {
	let path = "";
	const len = contour.length;
	for (let k = 0; k < len; k++) {
		const curr = contour[k];
		const next = contour[(k + 1) % len];
		if (!curr || !next) continue;
		if (k === 0) {
			const v = map(curr[0]);
			path += `M${ptStr(v[0], v[1])}`;
		}
		const p1 = map(curr[2]);
		const p2 = map(next[1]);
		const p3 = map(next[0]);
		path += `C${ptStr(p1[0], p1[1])} ${ptStr(p2[0], p2[1])} ${ptStr(p3[0], p3[1])}`;
	}
	return `${path}Z`;
}

export const REST_BODY_PATH = buildContourPath(BODY_CONTOUR, (p) => p);
export const REST_TIP_PATH = buildContourPath(TIP_CONTOUR, (p) => p);

export function createSpring(x: number, k: number, z: number): Spring {
	return { x, v: 0, g: x, k, z };
}

export function stepSpring(s: Spring, dt: number, reduced: boolean): void {
	if (reduced) {
		s.x = s.g;
		s.v = 0;
		return;
	}
	const a = s.k * (s.g - s.x) - 2 * s.z * Math.sqrt(s.k) * s.v;
	s.v += a * dt;
	s.x += s.v * dt;
}

export function aimEye(spec: (typeof EYES_SPEC)[number], dx: number, dy: number): { x: number; y: number } {
	const d = Math.hypot(dx, dy) || 1;
	const m = Math.tanh(d / 260);
	return {
		x: (dx / d) * m * spec.r[0] - spec.o[0],
		y: (dy / d) * m * spec.r[1] * (dy > 0 ? 1.7 : 1) - spec.o[1],
	};
}

export function lidAt(t: number, amp: number): number {
	if (t < 83) return amp * (t / 83) ** 2;
	if (t < 133) return amp;
	if (t < 366) return amp * (1 - (t - 133) / 233) ** 3;
	return 0;
}

export function sqTransform(i: 0 | 1, c: number): string {
	const [x, y] = EYES_SPEC[i].sq;
	return `translate(${x} ${y}) scale(${f1(1 + 0.05 * c)} ${(1 - 0.5 * c).toFixed(3)}) translate(${-x} ${-y})`;
}

export function lidTransform(i: 0 | 1, c: number): string {
	return `translate(0 ${f1(-(1 - c) * EYES_SPEC[i].lidTravel - c * 44)})`;
}

export function holdState(t: number): SinkState {
	return { c: 1 + 0.018 * Math.sin((2 * Math.PI * t) / HOLD_PERIOD_MS), g: 1 };
}

export function sinkState(t: number, mode: "full" | "stay"): SinkState | null {
	if (t < 120) return { c: 0, g: 0 };
	if (mode === "stay" && t >= 1120) return holdState(t - 1120);
	if (t < 820) {
		const c = easeOutCubic((t - 120) / 700);
		return { c, g: smoothstep(c / 0.75) };
	}
	if (t < 1120) {
		const k = (t - 820) / 300;
		return { c: 1 + 0.05 * Math.sin(k * Math.PI * 2) * (1 - k), g: 1 };
	}
	if (t < 1950) return { c: 1, g: 1 };
	if (t < 3150) {
		const k = (t - 1950) / 1200;
		const kb = clamp((k - 0.45) / 0.4, 0, 1);
		return {
			c: 1 - smoothstep((k - 0.2) / 0.5),
			cl: 1 - smoothstep(k / 0.45),
			g: 1 - smoothstep(k / 0.62),
			bw: k < 0.45 ? -20 + 110 * smoothstep(k / 0.45) : 90 + 510 * smoothstep(kb),
			bl: smoothstep(k / 0.12) * (1 - smoothstep((k - 0.4) / 0.12)),
			ba:
				0.2 *
				smoothstep((k - 0.35) / 0.12) *
				(1 - 0.35 * smoothstep((kb - 0.25) / 0.45)) *
				(1 - smoothstep((kb - 0.7) / 0.3)),
		};
	}
	if (t < 3350) {
		const k = (t - 3150) / 200;
		return { c: 0.012 * Math.sin(k * Math.PI), g: 0 };
	}
	return null;
}

function sinkPoint(q: Point, S: SinkState): Point {
	const c = S.c;
	const g = S.g;
	const bw = S.bw ?? 0;
	const ba = S.ba ?? 0;
	const blAmp = S.bl ?? 0;
	const cl = S.cl === undefined ? c : S.cl;
	const h = Math.max(0, FLOOR_Y - q[1]);
	const hl = (x: number) => (1 - cl) * x + Math.max(0, cl) * TB * 0.72 * (x / H0) ** 0.7;
	const hb0 = TB * c + H0 * (1 - c);
	const dH = Math.max(0, hl(LT) + 22 - hb0);
	let hs: number;
	let sx: number;
	if (h >= H0) {
		const cc = Math.max(0, c);
		hs = TB * c + H0 * (1 - c) + (h - H0) * (1 - 0.1 * c) + dH;
		sx = 1 + 0.05 * cc + 0.13 * cc * smoothstep((H0 + 90 - h) / 90) + Math.min(0, c) * 1.1;
	} else {
		const r = h / H0;
		hs = h <= LT ? hl(h) : hl(LT) + ((h - LT) / (H0 - LT)) * (hb0 + dH - hl(LT));
		sx = 1 + g * 0.32 * (1 - r) + Math.min(0, c) * 1.1 * r;
	}
	const dx = (q[0] - SCX) * sx;
	const bx = ba * 190 * Math.exp(-(((h - bw) / 85) ** 2)) * clamp(dx / 190, -1, 1);
	let bl = 0;
	if (blAmp > 0 && h < 130) {
		const lc = q[0] < 300 ? null : q[0] < 660 ? 510 : 840;
		const w = blAmp * 48 * Math.exp(-(((h - bw) / 45) ** 2)) * (1 - smoothstep((h - 80) / 50));
		bl = lc === null ? 0 : w * clamp((q[0] - lc) / 90, -1, 1);
	}
	return [SCX + dx + bx + bl, FLOOR_Y - hs];
}

function catmullPath(pts: readonly Point[]): string {
	const first = pts[0];
	if (!first) return "";
	let d = `M${ptStr(first[0], first[1])}`;
	for (let i = 0; i < pts.length - 1; i++) {
		const p1 = pts[i];
		const p2 = pts[i + 1];
		if (!p1 || !p2) continue;
		const p0 = pts[i - 1] ?? p1;
		const p3 = pts[i + 2] ?? p2;
		d += `C${ptStr(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)} ${ptStr(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)} ${ptStr(p2[0], p2[1])}`;
	}
	return d;
}

function ellipsePath(x: number, y: number, rx: number, ry: number): string {
	const a = 0.5523 * rx;
	const b = 0.5523 * ry;
	return `M${f1(x + rx)} ${y}C${f1(x + rx)} ${f1(y + b)} ${f1(x + a)} ${f1(y + ry)} ${x} ${f1(y + ry)}C${f1(x - a)} ${f1(y + ry)} ${f1(x - rx)} ${f1(y + b)} ${f1(x - rx)} ${y}C${f1(x - rx)} ${f1(y - b)} ${f1(x - a)} ${f1(y - ry)} ${x} ${f1(y - ry)}C${f1(x + a)} ${f1(y - ry)} ${f1(x + rx)} ${f1(y - b)} ${f1(x + rx)} ${y}Z`;
}

export function computeSinkFrame(S: SinkState, nowMs: number): SinkFrame {
	const map = (q: Point) => sinkPoint(q, S);
	const c = S.c;
	const g = S.g;
	const h = S.h === undefined ? g : S.h;
	const st = smoothstep(g / 0.35);

	const bodyPath = buildContourPath(BODY_CONTOUR, map);
	const tipPath = buildContourPath(TIP_CONTOUR, map);
	const qL = sinkPoint(EYE_ANCHORS[0], S);
	const qR = sinkPoint(EYE_ANCHORS[1], S);
	const eyeTransforms: readonly [string, string] = [
		`translate(${ptStr(qL[0] - EYE_ANCHORS[0][0], qL[1] - EYE_ANCHORS[0][1])})`,
		`translate(${ptStr(qR[0] - EYE_ANCHORS[1][0], qR[1] - EYE_ANCHORS[1][1])})`,
	];

	let puddlePath = "";
	if (g > 0.01 || h > 0.03) {
		const L = sinkPoint([66, FLOOR_Y], S)[0] - 30 * g;
		const R = sinkPoint([955, FLOOR_Y], S)[0] + 90 * g;
		const N = 90;
		const pts: Point[] = [[L, FLOOR_Y + 1]];
		const bl = sinkPoint([141, FLOOR_Y - H0], S);
		const br = sinkPoint([955, FLOOR_Y - H0], S);
		const xl = bl[0] - 8;
		const xr = br[0] + 8;
		const hb = FLOOR_Y - br[1];
		const top = ((hb + 22) * (g + h) * st) / 2;
		const lam = 210 * (0.4 + 0.6 * g) * (0.35 + 0.65 * g);
		for (let i = 0; i <= N; i++) {
			const u = i / N;
			const x = L + (R - L) * u;
			const rim =
				PV *
				64 *
				Math.sqrt(h) *
				(1 + 0.45 * (h - g)) *
				roundLip(u / 0.04) *
				roundLip((1 - u) / 0.035) *
				(1 +
					0.07 * Math.sin(u * 19 + nowMs / 420) +
					0.5 * Math.exp(-(((u - 0.88) / 0.04) ** 2)) +
					0.28 * Math.exp(-(((u - 0.12) / 0.045) ** 2)));
			let hh: number;
			if (x >= xl && x <= xr) {
				hh = Math.max(rim * st, top);
			} else {
				const dd = x < xl ? xl - x : x - xr;
				const k = Math.max(0, 1 - dd / lam);
				hh = rim + Math.max(0, top - rim) * k * k * k;
			}
			pts.push([x, FLOOR_Y - hh]);
		}
		pts.push([R, FLOOR_Y + 1]);
		const bot: Point[] = [];
		for (let i = N; i >= 0; i--) {
			const u = i / N;
			bot.push([
				L + (R - L) * u,
				FLOOR_Y +
					1 +
					((st * PV * 46 * (g + h)) / 2) *
						roundLip(u / 0.05) *
						roundLip((1 - u) / 0.05) *
						(1 + 0.16 * Math.sin(u * 11 + 0.6) + 0.1 * Math.sin(u * 27)),
			]);
		}
		puddlePath = `${catmullPath(pts)}${catmullPath([[R, FLOOR_Y + 1], ...bot.slice(1)]).replace(/^M[^C]*/, "")}Z`;
		const dropK = smoothstep((g - 0.7) / 0.3) * smoothstep((c - 0.7) / 0.3);
		if (dropK > 0.01) {
			puddlePath +=
				ellipsePath(R + 44, FLOOR_Y + 16, 30 * dropK, 13 * dropK) +
				ellipsePath(R + 96, FLOOR_Y + 22, 16 * dropK, 8 * dropK);
		}
	}

	const gooStdDev = 24 * clamp(Math.max(c, g, S.h ?? 0) * 1.6, 0, 1);
	return { bodyPath, tipPath, puddlePath, eyeTransforms, gooStdDev };
}

export function bodyBreathTransform(nowMs: number, reduced: boolean): string {
	const br = reduced ? 0 : Math.sin((nowMs / 1000) * 2 * Math.PI * 0.42) * 0.008;
	return `translate(510 787) scale(1 ${(1 + br).toFixed(3)}) translate(-510 -787)`;
}
