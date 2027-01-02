import { createContext, useLayoutEffect, useRef } from "react";
import loop from "../../assets/monti-loop.json";
import { useUiMessages } from "../../lib/i18n.tsx";
import { inkAlong } from "../../lib/ink.ts";

// Monti가 손끝으로 그은 한 고리. 제안이 걸린 칸의 이름 옆에 그어지며 나타나고, 수락하거나 거절하거나 직접 고치면 제안과 함께 바로 사라진다.

/** 긋는 시간(ms). 제안이 오는 순간 눈은 채팅에 있으므로, 칸으로 눈을 옮겨도 긋는 모습이 남아 있을 만큼 길다. */
const DRAW_MS = 700;

/** 누를 수 있는 고리에 마우스를 올렸을 때 다시 긋는 시간(ms). 손에 바로 답해야 하므로 처음보다 짧다. */
const REDRAW_MS = 450;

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
 * 나타날 때 한 번 그어지고, 버튼 안에 있으면(제안 창을 여는 고리) 마우스를 올릴 때마다 처음부터 다시 그어진다. 움직임 줄이기 설정에서는 다 그은 고리가 바로 선다.
 */
export function AiMark(inputProps: AiMarkProps) {
	const uiText = useUiMessages();
	const { id, label = uiText.aiMark } = inputProps;

	const ink = useRef<SVGPathElement>(null);
	useLayoutEffect(() => {
		const path = ink.current;
		if (!path || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		let frame = 0;
		const write = (duration: number) => {
			path.setAttribute("d", "");
			const start = performance.now();
			frame = requestAnimationFrame(function draw(now) {
				const t = Math.min(1, Math.max(0, (now - start) / duration));
				path.setAttribute("d", loopInk(hand(t)).d);
				frame = t < 1 ? requestAnimationFrame(draw) : 0;
			});
		};
		// 긋는 중에 다시 올려도 처음부터 다시 긋지 않는다.
		const rewrite = () => {
			if (!frame) write(REDRAW_MS);
		};
		write(DRAW_MS);
		const button = path.closest("button");
		button?.addEventListener("pointerenter", rewrite);
		return () => {
			cancelAnimationFrame(frame);
			button?.removeEventListener("pointerenter", rewrite);
		};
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
				<path ref={ink} d={loop.d} />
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
