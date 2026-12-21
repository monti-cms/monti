import type { ReactNode } from "react";

// 확인한 뒤 원문 글이 어떻게 바뀌었는지 보인다. `이전 원문`과 `현재 원문` 두 줄을 테두리 · 선 없이 쌓는다.
// 위 줄은 채운 면(`fill`)에 지운 글을 옅은 위험 면에 취소선으로, 아래 줄은 판 위에 그대로 더한 글을 `fill-hover` 면에 굵은 본 글자로 짚는다.
// 태그 · 값 하나 · 미디어의 비교는 `source-diff-values.tsx`에 있다.

export interface SourceDiffPart {
	text: string;
	/** 더한 글(`added`)이나 지운 글(`removed`). 없으면 그대로인 글이다. */
	change?: "added" | "removed";
}

export interface SourceDiffProps {
	/** 부르는 쪽이 확인했던 원문과 지금 원문으로 만든 조각들. */
	parts: readonly SourceDiffPart[];
	/** 두 줄의 이름. 기본 `이전 원문` · `현재 원문`. */
	labels?: { before?: string; after?: string };
}

/** 남는 글 없이 통째로 바뀐 비교인지. 그러면 줄 전체가 바뀐 것이라 줄 안에서 따로 짚지 않는다. */
function isWholeReplacement(parts: readonly SourceDiffPart[]) {
	let removed = false;
	let added = false;
	for (const { text, change } of parts) {
		if (change === "removed") removed ||= text !== "";
		else if (change === "added") added ||= text !== "";
		else if (text.trim() !== "") return false;
	}
	return removed && added;
}

/** 한 줄(`before`는 그대로인 글 + 지운 글, `after`는 그대로인 글 + 더한 글)의 조각들. */
function rowPieces(parts: readonly SourceDiffPart[], side: "before" | "after", whole: boolean) {
	const pieces: ReactNode[] = [];
	let offset = 0;
	for (const { text, change } of parts) {
		const key = `${offset}-${change ?? "same"}`;
		offset += text.length;
		if (text === "") continue;
		if (change === "removed" && side === "before") {
			pieces.push(
				<del
					key={key}
					data-slot="source-diff-removed"
					className={whole ? "no-underline" : "rounded-mark bg-danger-soft px-1 text-danger line-through"}
				>
					{text}
				</del>,
			);
		} else if (change === "added" && side === "after") {
			pieces.push(
				<ins
					key={key}
					data-slot="source-diff-added"
					className={whole ? "no-underline" : "rounded-mark bg-fill-hover px-1 font-semibold text-ink no-underline"}
				>
					{text}
				</ins>,
			);
		} else if (change === undefined && !(whole && text.trim() === "")) {
			pieces.push(text);
		}
	}
	return pieces;
}

/**
 * 원문 글의 비교. 위 줄 `이전 원문`(채운 면)에 지운 글, 아래 줄 `현재 원문`(판 위 그대로)에 더한 글을 짚는다.
 * 통째로 바뀌었으면 두 줄이 그대로 이전 · 지금 글이라 줄 안에서 따로 짚지 않는다.
 */
export function SourceDiff({ parts, labels }: SourceDiffProps) {
	const whole = isWholeReplacement(parts);
	return (
		<SourceDiffBands
			slot="source-diff"
			kind={whole ? "replace" : "inline"}
			labels={labels}
			before={<p className="wrap-anywhere m-0 text-type-body">{rowPieces(parts, "before", whole)}</p>}
			after={<p className="wrap-anywhere m-0 text-type-body">{rowPieces(parts, "after", whole)}</p>}
		/>
	);
}

/**
 * 비교의 두 줄 틀. 글 · 태그 · 미디어 비교가 같은 틀을 쓴다. index.ts로 내보내지 않는다.
 * `이전 원문`은 채운 면(`fill`, `control` 모서리)에, `현재 원문`은 면 없이 판 위에 선다.
 * 두 줄의 이름과 내용은 면 안쪽 10px에서 시작해, 카드의 머리 제목과 같은 18px 줄에 선다.
 */
export function SourceDiffBands({
	slot,
	kind,
	labels,
	before,
	after,
}: {
	slot: string;
	kind?: string;
	/** 두 줄의 이름. 기본 `이전 원문` · `현재 원문`. */
	labels?: { before?: string; after?: string };
	before: ReactNode;
	after: ReactNode;
}) {
	const { before: beforeLabel = "이전 원문", after: afterLabel = "현재 원문" } = labels ?? {};
	return (
		<div data-slot={slot} data-kind={kind} className="flex flex-col gap-3 font-sans text-ink">
			<div data-slot="source-diff-before" className="flex flex-col gap-1.5 rounded-control bg-fill px-2.5 py-2">
				<span className="font-semibold text-ink-soft text-type-caption">{beforeLabel}</span>
				{before}
			</div>
			<div data-slot="source-diff-after" className="flex flex-col gap-1.5 px-2.5 py-1">
				<span className="font-semibold text-ink-soft text-type-caption">{afterLabel}</span>
				{after}
			</div>
		</div>
	);
}
