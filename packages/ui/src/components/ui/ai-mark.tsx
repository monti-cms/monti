import loop from "../../assets/monti-loop.json";

// Monti가 손끝으로 그은 한 고리. 제안이 걸린 칸의 이름 옆에 서고, 수락하거나 거절하거나 직접 고치면 제안과 함께 사라진다.

export interface AiMarkProps {
	/** 컨트롤의 `aria-describedby`가 가리킬 이름. 고리의 글은 컨트롤 이름이 아니라 설명으로 읽힌다. */
	id?: string;
}

/** AI가 제안한 값의 표시. 17×10px 빨간 한 고리이고, 화면 읽기 프로그램에는 `Monti가 제안한 값`으로 읽힌다. */
export function AiMark({ id }: AiMarkProps) {
	return (
		<span id={id} data-slot="ai-mark" className="relative inline-flex flex-none text-brand">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox={loop.viewBox}
				aria-hidden="true"
				className="h-2.5 w-4.25"
				fill="currentColor"
			>
				<path d={loop.d} />
			</svg>
			<span className="sr-only">Monti가 제안한 값</span>
		</span>
	);
}

/** 컨트롤의 설명 목록 뒤에 고리를 더한다. */
export function describedBy(own: string | undefined, markId: string | undefined) {
	return [own, markId].filter(Boolean).join(" ") || undefined;
}
