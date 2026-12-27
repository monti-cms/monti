import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";

// 확인한 뒤 원문 글이 어떻게 바뀌었는지 보인다. 줄 이름 없이 원문 카드의 `fill` 우물 안에 선다.
// 일부만 바뀌면 한 문단 안에 그대로인 글, 지운 글(옅은 위험 면에 취소선), 더한 글(`fill-hover` 면에 굵은 본 글자)을 섞는다.
// 태그 · 값 하나 · 미디어의 비교는 `source-diff-values.tsx`에 있다.

export interface SourceDiffPart {
	text: string;
	/** 더한 글(`added`)이나 지운 글(`removed`). 없으면 그대로인 글이다. */
	change?: "added" | "removed";
}

export interface SourceDiffProps {
	/** 부르는 쪽이 확인했던 원문과 지금 원문으로 만든 조각들. */
	parts: readonly SourceDiffPart[];
}

/** 남는 글 없이 통째로 바뀐 비교인지. 그러면 한 문단에 섞지 않고 이전 글과 지금 글을 두 문단으로 쌓는다. */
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

const MARK = {
	removed: "bg-danger-soft text-danger line-through",
	added: "bg-fill-hover font-semibold text-ink no-underline",
} as const;

export interface SourceDiffMarkProps {
	change: "added" | "removed";
	children: ReactNode;
}

/** 글 속의 지운 조각이나 더한 조각 하나. 글자 크기는 놓인 글을 따라, 제목과 본문 안에도 그대로 섞인다. */
export function SourceDiffMark({ change, children }: SourceDiffMarkProps) {
	const Tag = change === "removed" ? "del" : "ins";
	return (
		<Tag data-slot={`source-diff-${change}`} className={cn("rounded-mark box-decoration-clone px-1", MARK[change])}>
			{children}
		</Tag>
	);
}

/** 한 문단에 섞은 조각들. */
function inlinePieces(parts: readonly SourceDiffPart[]) {
	const pieces: ReactNode[] = [];
	let offset = 0;
	for (const { text, change } of parts) {
		const key = `${offset}-${change ?? "same"}`;
		offset += text.length;
		if (text === "") continue;
		if (change) {
			pieces.push(
				<SourceDiffMark key={key} change={change}>
					{text}
				</SourceDiffMark>,
			);
		} else {
			pieces.push(text);
		}
	}
	return pieces;
}

/** 한 쪽(지운 글이나 더한 글)만 이어 붙인 글. 통째로 바뀐 비교의 한 문단이다. */
function sideText(parts: readonly SourceDiffPart[], side: "removed" | "added") {
	return parts
		.filter((part) => part.change === side)
		.map((part) => part.text)
		.join("");
}

/**
 * 원문 글의 비교. 일부만 바뀌면 한 문단에 지운 글과 더한 글을 섞고,
 * 통째로 바뀌었으면 취소선 친 이전 글 아래에 굵은 지금 글을 쌓아 두 글이 뒤섞이지 않게 한다.
 */
export function SourceDiff({ parts }: SourceDiffProps) {
	if (isWholeReplacement(parts)) {
		return (
			<div data-slot="source-diff" data-kind="replace" className="flex flex-col gap-1.5 font-sans text-type-body">
				<p className="wrap-anywhere m-0">
					<del data-slot="source-diff-removed" className="text-danger line-through">
						{sideText(parts, "removed")}
					</del>
				</p>
				<p className="wrap-anywhere m-0">
					<ins data-slot="source-diff-added" className="font-semibold text-ink no-underline">
						{sideText(parts, "added")}
					</ins>
				</p>
			</div>
		);
	}
	return (
		<p data-slot="source-diff" data-kind="inline" className="wrap-anywhere m-0 font-sans text-ink text-type-body">
			{inlinePieces(parts)}
		</p>
	);
}
