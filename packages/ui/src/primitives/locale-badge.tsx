// 언어 코드 표시. 번역이 없는 글의 제목 옆에서 원문이 어느 언어인지 알린다(`KO`).

export interface LocaleBadgeProps {
	/** 언어 코드(`ko`). 대문자로 선다. */
	code: string;
}

export function LocaleBadge({ code }: LocaleBadgeProps) {
	return (
		<span
			data-slot="locale-badge"
			className="shrink-0 rounded-control bg-fill in-data-[state=selected]:bg-block px-1.5 py-0.5 font-mono text-ink-soft text-type-caption"
		>
			{code.toUpperCase()}
		</span>
	);
}
