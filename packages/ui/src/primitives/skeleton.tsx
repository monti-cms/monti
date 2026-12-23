import { cn } from "../lib/utils.ts";

// 불러오는 동안 자리를 잡아 두는 회색 면. 폭은 늘 감싼 칸을 채운다: 폭(`w-24`, `max-w-16`, `w-2/3`)은 부르는 쪽이 감싼 칸으로 정한다.

const CORNER = { mark: "rounded-mark", control: "rounded-control", block: "rounded-block" } as const;
const HEIGHT = { text: "h-3.5", line: "h-4", control: "h-8", fill: "h-full" } as const;
const MOTION = { none: "", delayed: "animate-delayed-reveal", pulse: "animate-pulse" } as const;

export interface SkeletonProps {
	/** 모서리. 글 줄은 `mark`, 컨트롤 · 미리보기 면은 `control`, 카드 · 그림은 `block`. */
	corner?: keyof typeof CORNER;
	/** 높이. `text` 14px 글 줄 · `line` 16px 글 줄 · `control` 32px 입력칸 · `fill` 감싼 칸 높이 그대로(기본). */
	height?: keyof typeof HEIGHT;
	/** `delayed`는 잠깐 뒤에 드러나 짧은 로딩에 깜빡이지 않고, `pulse`는 숨 쉬듯 흐려졌다 돌아온다. 없으면 가만히 선다. */
	motion?: keyof typeof MOTION;
}

/** 로딩 자리 표시. 화면 읽기에는 숨긴다(로딩 문구는 부르는 쪽이 따로 알린다). */
export function Skeleton({ corner = "mark", height = "fill", motion = "none" }: SkeletonProps) {
	return (
		<span
			data-slot="skeleton"
			aria-hidden="true"
			className={cn("block w-full shrink-0 bg-fill", CORNER[corner], HEIGHT[height], MOTION[motion])}
		/>
	);
}
