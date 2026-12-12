import { MONTI_EYES_MASK as eyesMask } from "../assets/monti-eyes.ts";
import { cx } from "../lib/cx.ts";

// v18b/editor/eyes.mjs의 eyes()를 그대로 옮겼다: 흰 눈 모양(eyes.png)을 마스크로 쓰고 그 위에 눈동자 둘을 올린다.
const CW = 1085;
const CH = 533;
const PL = { x: 39, y: 235, w: 217, h: 243 };
const PR = { x: 643, y: 257, w: 220, h: 254 };
const POSE = { front: [0, 0], up: [95, -215] } as const;

const pct = (v: number, t: number) => `${((v / t) * 100).toFixed(3)}%`;
const pupil = (p: typeof PL, dx: number, dy: number) => ({
	left: pct(p.x + dx, CW),
	top: pct(p.y + dy, CH),
	width: pct(p.w, CW),
	height: pct(p.h, CH),
});

export type EyesPose = keyof typeof POSE;

/** monti의 눈. 다홍 바탕 위에 흰 눈으로 선다(아바타, 생각하는 중, 떠 있는 monti 버튼). */
export function MontiEyes({ width, pose = "front" }: { width: number; pose?: EyesPose }) {
	const [dx, dy] = POSE[pose];
	const mask = `url(${eyesMask})`;
	return (
		<span className={cx("monti-eyes")} style={{ width, height: Number(((width * CH) / CW).toFixed(1)) }}>
			<span className="monti-eyes-mask" style={{ WebkitMaskImage: mask, maskImage: mask }}>
				<i style={pupil(PL, dx, dy)} />
				<i style={pupil(PR, dx, dy)} />
			</span>
		</span>
	);
}
