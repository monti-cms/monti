import type { ReactNode } from "react";

// 확인한 뒤 원문 글이 어떻게 바뀌었는지 보인다. 빨강은 Monti의 제안에만 쓰므로, 바뀐 곳은 `status-changed` 밑줄과 취소선으로 그린다.

export interface SourceDiffPart {
	text: string;
	/** 더한 글(`added`)이나 지운 글(`removed`). 없으면 그대로인 글이다. */
	change?: "added" | "removed";
}

export interface SourceDiffProps {
	/** 부르는 쪽이 확인했던 원문과 지금 원문으로 만든 조각들. */
	parts: readonly SourceDiffPart[];
}

/** 원문 글의 비교. 더한 글은 굵은 주황 밑줄, 지운 글은 흐린 글자에 주황 취소선이다. 면은 깔지 않는다. */
export function SourceDiff({ parts }: SourceDiffProps) {
	const pieces: ReactNode[] = [];
	let offset = 0;
	for (const { text, change } of parts) {
		const key = `${offset}-${change ?? "same"}`;
		offset += text.length;
		if (text === "") continue;
		if (change === "added") {
			pieces.push(
				<ins
					key={key}
					data-slot="source-diff-added"
					className="text-ink underline decoration-2 decoration-status-changed underline-offset-2"
				>
					{text}
				</ins>,
			);
		} else if (change === "removed") {
			pieces.push(
				<del
					key={key}
					data-slot="source-diff-removed"
					className="text-line-strong line-through decoration-status-changed"
				>
					{text}
				</del>,
			);
		} else {
			pieces.push(text);
		}
	}
	return <span data-slot="source-diff">{pieces}</span>;
}
