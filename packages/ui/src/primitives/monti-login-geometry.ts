import {
	clamp,
	EYE_SHAPE,
	FLAT_OUTLINE,
	FLOOR_Y,
	type FlowPose,
	flowAt,
	LID_SHAPE,
	lerp,
	mix,
	type Point2,
	REST_OUTLINE,
	ramp,
	windowed,
} from "./monti-login-data.ts";

// `monti_brand` Motion 1.14 (`interactive/monti.js`)의 로그인 자세 기하·경로 계산.

const PI = Math.PI;
const pulse = (t: number, at: number, width: number) => Math.exp(-(((t - at) / width) ** 2));
const damp = (t: number, w: number, k: number) => (t <= 0 ? 0 : Math.sin(w * t) * Math.exp(-k * t));
const blink = (t: number, a: number, f = 1) => windowed((t - a) / f, 0, 0.107, 0.142, 0.301);

export type LoginClip = "idle" | "melt" | "puddle" | "recover";

export const LOGIN_DURATIONS: Record<LoginClip, number> = {
	idle: 5.6,
	melt: 1.6,
	puddle: 3.4,
	recover: 1.4,
};
export const LOGIN_STILL_TIMES: Record<LoginClip, number> = {
	idle: 0,
	melt: 1.55,
	puddle: 0.31,
	recover: 0.64,
};

export interface BezierShape {
	v: Point2[];
	i: Point2[];
	o: Point2[];
	c: boolean;
	alpha?: number;
}

export interface LoginState {
	m: number;
	spread: number;
	sh: number;
	tilt: number;
	lag: number;
	sway: number;
	close: number;
	peek: number;
	sad: number;
	x: number;
	y: number;
	wide: number;
	drift: number;
	flow?: FlowPose;
}

export type PartKey = "body" | "tip" | "whiteL" | "pupilL" | "whiteR" | "pupilR";
export type PartsMap = Record<PartKey, BezierShape>;

function spline(q: readonly Point2[]): BezierShape {
	const n = q.length;
	const v: Point2[] = [];
	const i: Point2[] = [];
	const o: Point2[] = [];
	for (let j = 0; j < n; j += 1) {
		const a = q[(j + n - 1) % n] ?? [0, 0];
		const b = q[j] ?? [0, 0];
		const c = q[(j + 1) % n] ?? [0, 0];
		const h: Point2 = [(c[0] - a[0]) / 6, (c[1] - a[1]) / 6];
		v.push([(a[0] + 4 * b[0] + c[0]) / 6, (a[1] + 4 * b[1] + c[1]) / 6]);
		o.push(h);
		i.push([-h[0], -h[1]]);
	}
	return { v, i, o, c: true };
}

export function loginState(name: LoginClip, t: number): LoginState {
	const p: LoginState = {
		m: 0,
		spread: 0,
		sh: 0,
		tilt: 0,
		lag: 0,
		sway: 0,
		close: 0,
		peek: 0,
		sad: 0,
		x: -0.56,
		y: 0.64,
		wide: 0,
		drift: 0,
	};
	if (name === "idle") {
		const a = (t * 2 * PI) / 5.6;
		p.sh = 0.012 * Math.sin(2 * a);
		p.lag = 0.009 * (Math.sin(2 * a - 0.82) + 0.73 * Math.cos(a));
		p.sway = 6 * Math.sin(a);
		const glance = windowed(t, 1.49, 1.68, 2.47, 2.67);
		p.x += 0.85 * glance;
		p.y -= 0.42 * glance;
		p.close = blink(t, 2.43) + blink(t, 4.92, 0.84);
		return p;
	}
	if (name === "recover") {
		const flow = flowAt(t);
		p.flow = flow;
		p.sad = flow.face[10] ?? 0;
		p.spread = flow.face[11] ?? 0;
		p.x = -0.19 - 0.37 * ramp(t, 0.62, 1.17);
		p.y = 0.64 + 0.27 * p.sad - 0.78 * windowed(t, 0.09, 0.45, 0.52, 0.965);
		return p;
	}
	const hold = name === "puddle";
	const u = hold ? 1.75 : t;
	const v = u - 2.1;
	const sink = ramp(u, 0.52, 1.07);
	const up = ramp(v, 0.08, 1.03);
	p.m = sink * (1 - up);
	p.spread = ramp(u, 0.61, 1.19) * (1 - ramp(v, 0, 0.84));
	const impact = damp(u - 0.9, 13, 6) * (1 - ramp(u, 1.32, 1.6));
	const back = damp(v - 0.77, 10.8, 4.8) * ramp(v, 0.77, 0.97) * (1 - ramp(v, 1.66, 2.05));
	const breathe = hold ? Math.sin((2 * PI * t) / 3.4) : windowed(u, 1.62, 1.86, 1.88, 2.1);
	p.sh = 0.038 * pulse(u, 0.43, 0.15) * ramp(u, 0, 0.15) - 0.115 * impact + 0.147 * back - 0.012 * breathe;
	p.lag =
		0.038 * pulse(u, 0.75, 0.19) - 0.006 * breathe - 0.058 * pulse(v, 0.54, 0.22) * ramp(v, 0, 0.16) + 0.063 * back;
	p.sway = -16 * pulse(u, 0.86, 0.31) + 20 * pulse(v, 0.62, 0.29) - 14 * back;
	p.drift = impact * 82 + 6 * breathe;
	p.tilt = 0.034 * pulse(u, 0.7, 0.23) - 0.038 * pulse(v, 0.7, 0.27);
	p.close = windowed(u, 0.37, 0.56, 1.29, 1.59) + blink(v, 0.13, 1.45) + (hold ? blink(t, 2, 1.8) : 0);
	p.sad = windowed(u, 0.12, 0.4, 2.28, 2.96);
	p.x += 0.37 * windowed(u, 0.28, 0.76, 2.82, 3.47);
	p.y += 0.27 * p.sad - 0.81 * windowed(v, 0.24, 0.61, 0.91, 1.42);
	p.wide = 0.09 * pulse(v, 1.02, 0.21);
	return p;
}

function makeBody(p: LoginState): BezierShape {
	if (p.flow) return spline(p.flow.pose);
	const { sh, lag, tilt, sway, m, spread, drift } = p;
	const q: Point2[] = REST_OUTLINE.map(([X, Y], j) => {
		const foot = ramp(Y, 545, 750);
		const [x, y] = lerp([X, Y], FLAT_OUTLINE[j] ?? [X, Y], mix(m, spread, foot));
		const h = clamp((FLOOR_Y - y) / 537);
		const side = (x - 569) / 386;
		const loose = (1 - h) * Math.min(1, side * side);
		const stick = 0.22 + 0.78 * ramp(h, 0, 0.32);
		const dx =
			-(sh + 0.3 * lag) * (x - 569) * (0.49 + 0.46 * Math.sin(PI * h)) * stick +
			sway * h +
			drift * loose * side +
			m * side * 36 * Math.sin(PI * clamp(h * 1.84));
		const dy =
			-(FLOOR_Y - y) * (sh + lag * (0.55 - side) + tilt * side) +
			Math.max(0, -sh) * 108 * (1 - ramp(Y, 595, 755)) * ramp(Y, 445, 610) * (1 - m);
		const pinned = (j >= 13 && j <= 15) || (j >= 24 && j <= 26) || (j >= 35 && j <= 37);
		return [x + dx, pinned ? FLOOR_Y : Math.min(FLOOR_Y, y + dy)];
	});
	return spline(q);
}

function cap(b: BezierShape, p: LoginState): BezierShape {
	const v = b.v.slice(34, 40);
	const i = b.i.slice(34, 40).map((pt): Point2 => [pt[0], pt[1]]);
	const o = b.o.slice(34, 40).map((pt): Point2 => [pt[0], pt[1]]);
	const [x, y] = v[0] ?? [0, 0];
	const [u, w] = v[v.length - 1] ?? [0, 0];
	const dx = u - x;
	const dy = w - y;
	const k = mix(0.36, 0.14, p.spread);
	i[0] = [0.14 * dx - k * dy, 0.14 * dy + k * dx];
	o[o.length - 1] = [-0.14 * dx - k * dy, -0.14 * dy + k * dx];
	return { v, i, o, c: true };
}

function underTip(body: BezierShape): BezierShape {
	const join = (pts: readonly Point2[]): Point2[] => [...pts.slice(0, 35), ...pts.slice(39)].map(([x, y]) => [x, y]);
	const v = join(body.v);
	const i = join(body.i);
	const o = join(body.o);
	const [x, y] = v[34] ?? [0, 0];
	const [u, w] = v[35] ?? [0, 0];
	o[34] = [(u - x) / 3, (w - y) / 3];
	i[35] = [(x - u) / 3, (y - w) / 3];
	return { v, i, o, c: true };
}

function ellipse(x: number, y: number, w: number, h: number): BezierShape {
	const k = 0.55228475;
	return {
		v: [
			[x, y - h],
			[x + w, y],
			[x, y + h],
			[x - w, y],
		],
		i: [
			[-k * w, 0],
			[0, -k * h],
			[k * w, 0],
			[0, k * h],
		],
		o: [
			[k * w, 0],
			[0, k * h],
			[-k * w, 0],
			[0, -k * h],
		],
		c: true,
	};
}

function faceParts(p: LoginState): Pick<PartsMap, "whiteL" | "pupilL" | "whiteR" | "pupilR"> {
	const { m, sh, lag, tilt, sway, sad, x, y, wide } = p;
	const buildEye = (side: -1 | 1) => {
		const c = clamp(p.close - (side > 0 ? p.peek * 0.53 : 0));
		const h = 1 + (sh + 0.55 * lag + tilt * 0.35 * side);
		const gx = clamp(x, -1, 1);
		const gy = clamp(y, -1, 1 + 0.35 * (1 - c));
		const peerDown = Math.max(0, gy - 0.64) * (1 - c) * (1 - m);
		let cx = 558 + side * (133 + 5 * m) * (1 - 0.45 * sh) + sway * 0.76 - 10 * m;
		let cy = FLOOR_Y - (FLOOR_Y - (427 + side * 6 + 202 * m)) * (h - 0.34 * side * lag) + 9 * sad + 26 * peerDown;
		let w = (1 + wide - 0.055 * sh) * (1 - 0.08 * m);
		let sy = (1 + wide + 0.39 * sh) * (1 - 0.27 * m);
		let theta = 0.058 * side - tilt * 0.95 - 0.19 * side * sad * (1 - c);
		if (p.flow) {
			const offset = side < 0 ? 0 : 5;
			cx = p.flow.face[offset] ?? cx;
			cy = p.flow.face[offset + 1] ?? cy;
			theta = p.flow.face[offset + 2] ?? theta;
			w = p.flow.face[offset + 3] ?? w;
			sy = p.flow.face[offset + 4] ?? sy;
		}
		const cos = Math.cos(theta);
		const sin = Math.sin(theta);
		const local = (a: number, b: number): Point2 => [cx + w * a * cos - sy * b * sin, cy + sy * b * cos + w * a * sin];
		const white = spline(
			EYE_SHAPE.map(([a, b], j) => {
				const [u, v] = LID_SHAPE[j] ?? [0, 0];
				const shapePt: Point2 = [a * (1 - (0.046 * b * side) / 110), b * (1 - 0.263 * sad) + 17 * sad];
				const [lx, ly] = lerp(shapePt, [u, v - 7], c);
				return local(lx, ly);
			}),
		);
		const [px, py] = local(41 * gx * (1 - 0.55 * c), (37 * gy * (1 - 0.46 * sad) + 17 * sad) * (1 - c) + 18 * c);
		const pupil = ellipse(
			px,
			py,
			47 * w * (1 - 0.42 * c) * (1 - ramp(c, 0.63, 0.82)),
			51 * sy * (1 - 0.23 * sad) * (1 - 0.49 * c) * (1 - ramp(c, 0.46, 0.71)),
		);
		pupil.alpha = 1 - ramp(c, 0.69, 0.71);
		return { white, pupil };
	};
	const left = buildEye(-1);
	const right = buildEye(1);
	return { whiteL: left.white, pupilL: left.pupil, whiteR: right.white, pupilR: right.pupil };
}

export function loginFrame(p: LoginState): PartsMap {
	const b = makeBody(p);
	return { body: underTip(b), tip: cap(b, p), ...faceParts(p) };
}

export function toSvgPath(s: BezierShape): string {
	const n = s.v.length;
	const fmt = ([x, y]: Point2, [a, b]: Point2 = [0, 0]) =>
		`${Math.round((x + a) * 100) / 100} ${Math.round((y + b) * 100) / 100}`;
	let d = `M${fmt(s.v[0] ?? [0, 0])}`;
	for (let j = 0; j < n; j += 1) {
		const k = (j + 1) % n;
		d += `C${fmt(s.v[j] ?? [0, 0], s.o[j])} ${fmt(s.v[k] ?? [0, 0], s.i[k])} ${fmt(s.v[k] ?? [0, 0])}`;
	}
	return `${d}Z`;
}
