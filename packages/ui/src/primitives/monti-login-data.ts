import raw from "../assets/monti-login-data.json";

// `monti_brand` Motion 1.14 (`interactive/monti.js`)의 공식 로그인 자세 제어점과 복귀 Hermite 궤적.
// 좌표 데이터는 `src/assets/monti-login-data.json`에 두고, 여기서 타입을 붙이고 궤적 함수를 미리 만든다.

export type Point2 = [number, number];

export const FLOOR_Y = 787;

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp = ([x, y]: readonly [number, number], [u, v]: readonly [number, number], t: number): Point2 => [
	mix(x, u, t),
	mix(y, v, t),
];
export const ramp = (t: number, a: number, b: number) => {
	const x = clamp((t - a) / (b - a));
	return x * x * (3 - 2 * x);
};
export const windowed = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) * (1 - ramp(t, c, d));

function toPoints(list: readonly (readonly number[])[]): Point2[] {
	return list.map(([x, y]) => [x ?? 0, y ?? 0]);
}

export const REST_OUTLINE: readonly Point2[] = toPoints(raw.rest);
export const FLAT_OUTLINE: readonly Point2[] = toPoints(raw.flat);
export const LID_SHAPE: readonly Point2[] = toPoints(raw.lid);
export const EYE_SHAPE: readonly Point2[] = toPoints(raw.eye);

const planted = (j: number) => (j >= 13 && j <= 15) || (j >= 24 && j <= 26) || (j >= 35 && j <= 37);

const FLOW_ENTRY: Point2[] = FLAT_OUTLINE.map(([x, y], j) => [
	x + ((x - 569) / 386) * 36 * Math.sin(Math.PI * clamp(((FLOOR_Y - y) / 537) * 1.84)),
	planted(j) ? FLOOR_Y : Math.min(FLOOR_Y, y),
]);
const FLOW_EXIT: Point2[] = REST_OUTLINE.map(([x, y], j) => [x, planted(j) ? FLOOR_Y : y]);
const FLOW_SETTLE: Point2[] = FLOW_EXIT.map(([x, y]) => {
	const u = clamp((FLOOR_Y - y) / 510);
	return [x - (x - 569) * 0.008 * u, y - 3.2 * u];
});

const FLOW_OUTLINES: readonly (readonly Point2[])[] = raw.flow.map((row, idx) => {
	if (idx === 0) return FLOW_ENTRY;
	if (idx === 7) return FLOW_SETTLE;
	if (idx === 8) return FLOW_EXIT;
	return toPoints(row.outline ?? []);
});

const FLOW_TIMES = raw.flow.map((row) => row.t);

function flowCurve(values: readonly number[]) {
	const d = values.slice(1).map((v, i) => (v - (values[i] ?? 0)) / ((FLOW_TIMES[i + 1] ?? 1) - (FLOW_TIMES[i] ?? 0)));
	const slopes = values.map((_, i) => {
		if (i === 0 || i === values.length - 1 || (d[i - 1] ?? 0) * (d[i] ?? 0) <= 0) return 0;
		const a = (FLOW_TIMES[i] ?? 0) - (FLOW_TIMES[i - 1] ?? 0);
		const b = (FLOW_TIMES[i + 1] ?? 0) - (FLOW_TIMES[i] ?? 0);
		return (3 * (a + b)) / ((a + 2 * b) / (d[i - 1] ?? 1) + (2 * a + b) / (d[i] ?? 1));
	});
	return (i: number, u: number, h: number) => {
		const k = 1 - u;
		const v0 = values[i] ?? 0;
		const v1 = values[i + 1] ?? 0;
		const s0 = slopes[i] ?? 0;
		const s1 = slopes[i + 1] ?? 0;
		return v0 * k * k * (1 + 2 * u) + v1 * u * u * (1 + 2 * k) + h * k * u * (k * s0 - u * s1);
	};
}

const FLOW_TRACKS = FLOW_ENTRY.map(
	(_, j) =>
		[
			flowCurve(FLOW_OUTLINES.map((outline) => outline[j]?.[0] ?? 0)),
			flowCurve(FLOW_OUTLINES.map((outline) => outline[j]?.[1] ?? 0)),
		] as const,
);
const FLOW_FACE = (raw.flow[0]?.face ?? []).map((_, j) => flowCurve(raw.flow.map((row) => row.face[j] ?? 0)));

export interface FlowPose {
	pose: Point2[];
	face: number[];
}

/** 녹은 상태에서 원래 모양으로 부드럽게 차오르는 비균일 단조 Hermite 보간 궤적. */
export function flowAt(t: number): FlowPose {
	let i = 0;
	while (i < FLOW_TIMES.length - 2 && t > (FLOW_TIMES[i + 1] ?? 0)) i += 1;
	const t0 = FLOW_TIMES[i] ?? 0;
	const h = (FLOW_TIMES[i + 1] ?? 1) - t0;
	const u = clamp((t - t0) / h);
	const pose: Point2[] = FLOW_TRACKS.map(([fx, fy], j) => [fx(i, u, h), planted(j) ? FLOOR_Y : fy(i, u, h)]);
	const face = FLOW_FACE.map((f) => f(i, u, h));
	return { pose, face };
}
