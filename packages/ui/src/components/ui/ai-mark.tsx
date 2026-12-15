import { createContext, useLayoutEffect, useRef } from "react";
import loop from "../../assets/monti-loop.json";
import { inkAlong } from "../../lib/ink.ts";

// Monti가 손끝으로 그은 한 고리. 제안이 걸린 칸의 이름 옆에 그어지며 나타나고, 수락하거나 거절하거나 직접 고치면 제안과 함께 바로 사라진다.

/** 긋는 시간(ms). 제안이 오는 순간 눈은 채팅에 있으므로, 칸으로 눈을 옮겨도 긋는 모습이 남아 있을 만큼 길다. */
const DRAW_MS = 700;

/** AI 제안 표시의 붓 자국을 긋는 차례대로 돌려준다. */
export const loopInk = inkAlong(loop.d);

/** 처음과 끝만 조금 느린 손놀림. */
const hand = (t: number) => t * 0.75 + t * t * (3 - 2 * t) * 0.25;

export interface AiMarkProps {
	/** 컨트롤의 `aria-describedby`가 가리킬 이름. 고리의 글은 컨트롤 이름이 아니라 설명으로 읽힌다. */
	id?: string;
	/** 화면 읽기 프로그램이 읽는 글. */
	label?: string;
}

/**
 * AI가 제안한 값의 표시. 17×10px 빨간 한 고리이고, 화면 읽기 프로그램에는 `Monti가 제안한 값`으로 읽힌다.
 * 나타날 때 한 번 그어진다. 움직임 줄이기 설정에서는 다 그은 고리가 바로 선다.
 */
export function AiMark({ id, label = "Monti가 제안한 값" }: AiMarkProps) {
	const path = useRef<SVGPathElement>(null);
	useLayoutEffect(() => {
		const element = path.current;
		if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		element.setAttribute("d", "");
		const start = performance.now();
		let frame = requestAnimationFrame(function draw(now) {
			const t = Math.min(1, Math.max(0, (now - start) / DRAW_MS));
			element.setAttribute("d", loopInk(hand(t)).d);
			if (t < 1) frame = requestAnimationFrame(draw);
		});
		return () => cancelAnimationFrame(frame);
	}, []);
	return (
		<span id={id} data-slot="ai-mark" className="relative inline-flex flex-none text-brand">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox={loop.viewBox}
				aria-hidden="true"
				className="h-2.5 w-4.25"
				fill="currentColor"
			>
				<path ref={path} d={loop.d} />
			</svg>
			<span className="sr-only">{label}</span>
		</span>
	);
}

/** 칸(Field)의 이름 옆에 선 고리의 `id`. 라디오처럼 한 칸에 컨트롤이 여럿이면, 제안과 상관없는 것은 자기 설명에서 이것을 뺀다. */
export const FieldMarkId = createContext<string | undefined>(undefined);

/** 컨트롤의 설명 목록 뒤에 고리를 더한다. */
export function describedBy(own: string | undefined, markId: string | undefined) {
	return [own, markId].filter(Boolean).join(" ") || undefined;
}
