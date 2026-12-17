import { edgeScrollSpeed } from "../../model/edge-scroll.ts";

/** 움직임 줄이기 설정에서의 일정한 속도(px/초). 화면 밖으로 옮기려면 스크롤이 필요하므로 끄지는 않는다. */
const CALM_SPEED = 240;
/** 한 프레임에 친 것으로 볼 가장 긴 시간(초). 화면이 잠시 멈췄다 이어져도 훌쩍 뛰지 않는다. */
const LONGEST_FRAME = 0.05;

/** 끄는 동안 포인터가 `viewport`의 위아래 가장자리에 있으면 스크롤한다. 포인터 높이는 프레임마다 다시 읽고, `signal`이 끊기면 멈춘다. */
export function runEdgeScroll(
	viewport: Element,
	{ startY, pointerY, signal }: { startY: number; pointerY: () => number; signal: AbortSignal },
): void {
	const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	let last = performance.now();
	// 1px보다 작은 나머지는 다음 프레임으로 넘긴다.
	let rest = 0;
	const step = (now: number) => {
		if (signal.aborted) return;
		const seconds = Math.min(Math.max(now - last, 0) / 1000, LONGEST_FRAME);
		last = now;
		const speed = edgeScrollSpeed(pointerY(), viewport.getBoundingClientRect(), startY);
		rest = speed === 0 ? 0 : rest + (calm ? Math.sign(speed) * CALM_SPEED : speed) * seconds;
		const whole = Math.trunc(rest);
		if (whole !== 0) viewport.scrollTop += whole;
		rest -= whole;
		requestAnimationFrame(step);
	};
	requestAnimationFrame(step);
}
