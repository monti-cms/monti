import { Fragment, type ReactNode } from "react";
import { BUILT_IN_BLOCK_TYPES, type FootnoteIndex } from "./footnotes";
import { componentOf, isRecord, isSafeUrl } from "./safe-url";
import type { Mark, MarkRenderProps, RenderComponents } from "./types";

export interface InlineRenderContext {
	components?: RenderComponents;
	footnotes: FootnoteIndex;
	allowFootnotes: boolean;
}

type BuiltInMarkRenderer = (children: ReactNode, key: string) => ReactNode;

function renderBold(children: ReactNode, key: string): ReactNode {
	return <strong key={key}>{children}</strong>;
}

function renderItalic(children: ReactNode, key: string): ReactNode {
	return <em key={key}>{children}</em>;
}

function renderUnderline(children: ReactNode, key: string): ReactNode {
	return <u key={key}>{children}</u>;
}

function renderStrike(children: ReactNode, key: string): ReactNode {
	return <s key={key}>{children}</s>;
}

function renderCode(children: ReactNode, key: string): ReactNode {
	return <code key={key}>{children}</code>;
}

function renderSup(children: ReactNode, key: string): ReactNode {
	return <sup key={key}>{children}</sup>;
}

function renderSub(children: ReactNode, key: string): ReactNode {
	return <sub key={key}>{children}</sub>;
}

const BUILT_IN_MARKS = new Map<string, BuiltInMarkRenderer>([
	["bold", renderBold],
	["italic", renderItalic],
	["underline", renderUnderline],
	["strike", renderStrike],
	["code", renderCode],
	["sup", renderSup],
	["sub", renderSub],
]);

function markAttrsOf(mark: Mark): Record<string, unknown> {
	const { type: _, ...attrs } = mark;
	return attrs;
}

function validMarksOf(raw: unknown): Mark[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<string>();
	const valid: Mark[] = [];
	for (const item of raw) {
		if (!isRecord(item) || typeof item.type !== "string" || seen.has(item.type)) continue;
		if (item.type === "link" && !isSafeUrl(item.href)) continue;
		seen.add(item.type);
		valid.push(item as Mark);
	}
	return valid;
}

function wrapMark(mark: Mark, children: ReactNode, key: string, components?: RenderComponents): ReactNode {
	if (BUILT_IN_BLOCK_TYPES.has(mark.type) || mark.type === "footnote") return children;
	const Custom = componentOf(components, mark.type);
	if (Custom) {
		const props: MarkRenderProps = { kind: "mark", type: mark.type, attrs: markAttrsOf(mark), children, mark };
		return <Custom key={key} {...props} />;
	}
	if (mark.type === "link" && isSafeUrl(mark.href)) {
		return (
			<a key={key} href={mark.href}>
				{children}
			</a>
		);
	}
	const builtIn = BUILT_IN_MARKS.get(mark.type);
	return builtIn ? builtIn(children, key) : children;
}

function renderTextNode(text: string, rawMarks: unknown, key: string, components?: RenderComponents): ReactNode {
	const marks = validMarksOf(rawMarks);
	let current: ReactNode = text;
	for (let i = marks.length - 1; i >= 0; i--) {
		current = wrapMark(marks[i], current, `${key}-m${i}`, components);
	}
	return <Fragment key={key}>{current}</Fragment>;
}

function renderFootnoteRef(id: string, key: string, ctx: InlineRenderContext): ReactNode {
	if (!ctx.allowFootnotes) return null;
	const ref = ctx.footnotes.nextRef(id);
	if (!ref) return null;
	return (
		<sup key={key}>
			<a id={ref.refId} href={`#${ref.fnId}`}>
				{ref.number}
			</a>
		</sup>
	);
}

/** 인라인 노드 배열을 React 요소 목록으로 렌더링한다. */
export function renderInlines(content: unknown, keyPrefix: string, ctx: InlineRenderContext): ReactNode[] {
	if (!Array.isArray(content)) return [];
	const out: ReactNode[] = [];
	content.forEach((node, index) => {
		if (!isRecord(node)) return;
		const key = `${keyPrefix}-i${index}`;
		if (node.type === "text" && typeof node.text === "string") {
			out.push(renderTextNode(node.text, node.marks, key, ctx.components));
		} else if (node.type === "hardBreak") {
			out.push(<br key={key} />);
		} else if (node.type === "footnoteRef" && typeof node.id === "string") {
			const rendered = renderFootnoteRef(node.id, key, ctx);
			if (rendered !== null) out.push(rendered);
		}
	});
	return out;
}
