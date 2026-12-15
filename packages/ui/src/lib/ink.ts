// 붓 자국(윤곽을 채운 경로)을 손이 지나간 순서로 다시 그린다.
// 고리는 자기 자신과 교차하므로, 다 그린 그림을 가려 두고 여는 방식은 나중에 그을 획까지 드러낸다. 그래서 "지금까지 그은 만큼"의 윤곽을 매번 새로 만든다.

type Point = [number, number];
type Curve = [number, number, number, number, number, number];

export interface Ink {
	/** 지금까지 그은 붓 자국의 경로. */
	d: string;
	/** 펜 끝의 자리와 반지름. */
	x: number;
	y: number;
	radius: number;
}

const mix = (a: Point, b: Point, u: number): Point => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

/** 곡선을 `u`에서 둘로 자른다. */
function split(from: Point, [ax, ay, bx, by, x, y]: Curve, u: number) {
	const a = mix(from, [ax, ay], u);
	const middle = mix([ax, ay], [bx, by], u);
	const b = mix([bx, by], [x, y], u);
	const left = mix(a, middle, u);
	const right = mix(middle, b, u);
	const at = mix(left, right, u);
	return { at, head: [...a, ...left, ...at], tail: [...right, ...b, x, y] };
}

/**
 * 붓 자국의 경로를 받아, 0~1 사이의 때를 주면 그때까지 그은 붓 자국을 돌려주는 함수를 만든다. 1이면 받은 경로 그대로다.
 * 경로는 `M 곡선들 A 곡선들 A Z`여야 한다: 한쪽 변을 따라 끝까지 가서 둥글게 돌고, 같은 수의 곡선으로 반대쪽 변을 돌아온다.
 */
export function inkAlong(d: string): (progress: number) => Ink {
	const sides: { start: Point; curves: Curve[] }[] = [];
	for (const [, command, args] of d.matchAll(/([MCA])([^MCAZ]*)/g)) {
		const n = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number);
		if (command === "C") for (let i = 0; i < n.length; i += 6) sides.at(-1)?.curves.push(n.slice(i, i + 6) as Curve);
		else sides.push({ start: n.slice(-2) as Point, curves: [] });
	}
	const [out, back] = sides;
	const count = out.curves.length;
	const left: Point[] = [out.start, ...out.curves.map((c): Point => [c[4], c[5]])];
	const right: Point[] = [back.start, ...back.curves.map((c): Point => [c[4], c[5]])].reverse() as Point[];
	const length = [0];
	for (let i = 1; i <= count; i++) {
		const [ax, ay] = mix(left[i - 1], right[i - 1], 0.5);
		const [bx, by] = mix(left[i], right[i], 0.5);
		length.push(length[i - 1] + Math.hypot(bx - ax, by - ay));
	}
	const startRadius = Math.hypot(left[0][0] - right[0][0], left[0][1] - right[0][1]) / 2;

	return (progress) => {
		const target = Math.min(1, Math.max(0, progress)) * length[count];
		let i = 0;
		while (i < count - 1 && length[i + 1] <= target) i++;
		const u = (target - length[i]) / (length[i + 1] - length[i]);
		const going = split(left[i], out.curves[i], u);
		// 반대쪽 변은 끝에서 처음으로 돌아오므로 거꾸로 센다.
		const coming = split(right[i + 1], back.curves[count - 1 - i], 1 - u);
		const radius = Math.hypot(going.at[0] - coming.at[0], going.at[1] - coming.at[1]) / 2;
		const [x, y] = mix(going.at, coming.at, 0.5);
		if (progress >= 1) return { d, x, y, radius };
		const there = [...out.curves.slice(0, i), going.head].map((c) => `C${c.join(" ")}`).join("");
		const again = [coming.tail, ...back.curves.slice(count - i)].map((c) => `C${c.join(" ")}`).join("");
		const tip = `A${radius} ${radius} 0 0 1 ${coming.at.join(" ")}`;
		const start = `A${startRadius} ${startRadius} 0 0 1 ${left[0].join(" ")}`;
		return { d: `M${left[0].join(" ")}${there}${tip}${again}${start}Z`, x, y, radius };
	};
}
