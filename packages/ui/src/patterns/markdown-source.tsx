import type { ReactNode } from "react";

// 마크다운 · MDX 원문을 Bear · Obsidian처럼 보인다: 기호까지 모두 글자로 두고, 기호는 흐리게, 내용은 제 모양으로 그린다.
// 모든 조각을 한 `pre` 안의 인라인으로 둔다. 블록이나 바깥 여백, CSS로 넣은 글자가 끼면 끌어 복사한 글이 원문과 달라진다.

const PART = {
	/** 문법 기호 · 주소 · 표의 구분 줄. */
	mark: "text-ink-soft",
	heading1: "text-type-prose-h1",
	heading2:
		"font-(weight:--monti-text-prose-h2-weight) text-(length:--monti-text-prose-h2-size)/(--monti-text-prose-h2-line) tracking-(--monti-text-prose-h2-tracking)",
	heading3:
		"font-(weight:--monti-text-prose-h3-weight) text-(length:--monti-text-prose-h3-size)/(--monti-text-prose-h3-line)",
	/** 4단계부터는 본문 크기에 굵기만 다르다. */
	heading4: "font-(weight:--monti-text-prose-h3-weight)",
	strong: "font-bold",
	emphasis: "italic",
	strike: "line-through",
	link: "underline underline-offset-2",
	quote: "text-ink-soft",
	/** 글 속의 코드. */
	code: "rounded-mark bg-fill box-decoration-clone px-1 font-mono text-(length:--monti-text-control-size)/(--monti-text-control-line)",
	/** 코드 블록 · 표현식 · `import` 문. */
	codeBlock: "font-mono text-(length:--monti-text-control-size)/(--monti-text-control-line)",
	/** JSX · HTML 태그와 지시자. */
	tag: "font-mono text-(length:--monti-text-control-size)/(--monti-text-control-line) text-ink-soft",
} as const;

export interface MarkdownSourceProps {
	/** 원문 글자와 `MarkdownSourcePart`들. 차례로 이으면 원문 그대로여야 한다. */
	children: ReactNode;
}

/**
 * 상자 없이 흰 판 위에 바로 흐르는 마크다운 · MDX 원문. 화면 전체가 원문 하나인 자리(`DocumentCanvas`의 본문)에 쓴다.
 * 긴 줄은 접는다. 스크롤과 키보드 초점은 둘러싼 `ScrollArea`가 맡으므로 스스로 초점을 받지 않는다.
 */
export function MarkdownSource({ children }: MarkdownSourceProps) {
	return (
		<pre
			data-slot="markdown-source"
			className="wrap-anywhere font-(weight:--monti-text-prose-weight) text-(length:--monti-text-prose-size)/(--monti-text-prose-line) m-0 min-w-0 whitespace-pre-wrap text-start font-sans text-ink tracking-(--monti-text-prose-tracking)"
		>
			{children}
		</pre>
	);
}

export interface MarkdownSourcePartProps {
	kind: keyof typeof PART;
	/** 글자와 더 안쪽의 조각(제목 안의 굵은 글). */
	children: ReactNode;
}

/** 원문의 한 조각. 글자를 더하거나 빼지 않고 모양만 입힌다. */
export function MarkdownSourcePart({ kind, children }: MarkdownSourcePartProps) {
	return (
		<span data-slot="markdown-source-part" data-kind={kind} className={PART[kind]}>
			{children}
		</span>
	);
}
