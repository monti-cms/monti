import data from "../assets/monti-stills.json";

// Monti 모션 묶음의 멈춘 그림(still SVG)에서 scripts/import-monti-motion.mjs가 만든 데이터(src/assets/monti-stills.json)를
// 처음 불러올 때 한 번 검사해 타입을 붙인다. JSON은 배열을 튜플로, 글자를 정해진 이름으로 읽지 못하기 때문이다.

const ROLES = ["body", "tip", "line", "white", "pupil"] as const;

/** [역할, 경로]. body는 몸, tip은 손끝, line은 손끝이 그은 선(굵기 14), white는 눈 흰자, pupil은 눈동자다. */
export type MontiStillPart = readonly [(typeof ROLES)[number], string];
type Frame = readonly [x: number, y: number, width: number, height: number];

function isRole(value: string): value is MontiStillPart[0] {
	return (ROLES as readonly string[]).includes(value);
}

function toParts(list: readonly (readonly string[])[]): MontiStillPart[] {
	return list.map(([role, d]) => {
		if (role === undefined || d === undefined || !isRole(role))
			throw new Error(`멈춘 그림 조각이 잘못되었습니다: ${role}`);
		return [role, d] as const;
	});
}

function toFrame([x, y, width, height]: readonly number[]): Frame {
	if (x === undefined || y === undefined || width === undefined || height === undefined) {
		throw new Error("움직임 범위는 숫자 네 개여야 합니다.");
	}
	return [x, y, width, height];
}

function mapValues<K extends string, A, B>(source: Record<K, A>, map: (value: A) => B): Record<K, B> {
	const out = {} as Record<K, B>;
	for (const key of Object.keys(source) as K[]) out[key] = map(source[key]);
	return out;
}

/** 전신 그림판. Lottie의 1024 정사각 캔버스와 같은 자리다. */
export const FULL_VIEWBOX = data.fullViewBox;
/** 눈 배지 그림판. Lottie의 720×497 캔버스와 같은 자리다. */
export const EYES_VIEWBOX = data.eyesViewBox;
/** 상태마다 움직임 전체가 지나가는 범위 [x, y, 너비, 높이](전신 그림판 단위). 전신은 이 틀만큼 자리를 잡는다. */
export const FULL_FRAMES = mapValues(data.frames, toFrame);
export const FULL_STILLS = mapValues(data.full, toParts);
export const EYES_STILLS = mapValues(data.eyes, toParts);
