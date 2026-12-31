import type { EditorCodeBlockConfig, EditorCodeBlockProps } from "@monti-cms/admin";
import type { Block } from "@monti-cms/core";
import { contentOf } from "../../code/notation/content";
import { readFence } from "../../code/notation/read-fence";
import { resolveCodeBlock } from "../../code/notation/resolve";
import { type CodeBlockAttrs, codeOf, lineStarts } from "../../code/shape";
import type { CodeRule, Inline, LineEffect, ResolvedCodeBlock, TextEffectRange } from "../../code/types";
import { type CodeLines, lineAt } from "./code-lines";

// 본문의 코드 블록과, 그 안의 표기(`// [!code ++]` · 메타)를 푼 모양 사이를 오간다. 표기가 남은 블록은 처음 고칠 때 글까지 한 번에 바꾼다.

export interface CodeDraft {
	/** 화면에 있는 코드. */
	code: string;
	/** 표기를 모두 푼 코드 블록. 줄은 지시자를 뺀 코드에서 센다. */
	source: ResolvedCodeBlock;
	/** 아직 풀지 않은 표기가 코드나 메타에 남았는지. */
	isRaw: boolean;
	/** 화면의 줄마다, 푼 코드의 줄. 지시자만 있던 줄은 `null`이다. */
	lines: readonly (number | null)[];
}

const isPlain = ({ attrs, content = [] }: Block) =>
	attrs?.lines === undefined &&
	attrs?.rules === undefined &&
	content.every((part) => part.type !== "text" || !part.marks?.length);

/** 화면의 줄마다 남는 줄을 센다. 지시자만 있는 줄은 그 줄만 읽어도 사라진다. */
function keptLines(code: string, language: string | undefined): (number | null)[] {
	let kept = 0;
	return code.split("\n").map((value) => {
		const isGone = value !== "" && codeOf(readFence({ lang: language, value }).content) === "";
		return isGone ? null : kept++;
	});
}

export function readDraft(block: Block, code: string): CodeDraft {
	const source = resolveCodeBlock(block);
	const hasNotation = source.code !== code;
	const isRaw = isPlain(block) && (hasNotation || (source.meta ?? "") !== (block.attrs?.meta ?? ""));
	const lines = hasNotation ? keptLines(code, source.language) : code.split("\n").map((_, index) => index);
	return { code, source, isRaw, lines };
}

/** 화면에서 고른 줄들을 푼 코드의 줄로 옮긴다. 지시자 줄만 골랐으면 다음에 남은 줄이다. */
export function sourceLines({ lines }: CodeDraft, { start, end }: CodeLines): CodeLines {
	const kept = lines.slice(start, end).filter((line) => line !== null);
	const [first] = kept;
	if (first !== undefined) return { start: first, end: (kept.at(-1) ?? first) + 1 };
	const next = lines.slice(end).find((line) => line !== null) ?? lines.findLast((line) => line !== null) ?? 0;
	return { start: next, end: next + 1 };
}

/** 푼 코드의 줄들을 화면의 줄로 옮긴다. */
export const screenLines = ({ lines }: CodeDraft, { start, end }: CodeLines): CodeLines => ({
	start: lines.indexOf(start),
	end: lines.indexOf(end - 1) + 1,
});

/** 푼 코드의 줄 효과를 화면의 줄로 옮긴다. */
export const screenEffects = (draft: CodeDraft): LineEffect[] =>
	draft.source.lines.map((effect) => ({ ...effect, ...screenLines(draft, effect) }));

export const screenRules = ({ source, lines }: CodeDraft): CodeRule[] =>
	source.rules.map((rule) => (rule.line === undefined ? rule : { ...rule, line: lines.indexOf(rule.line) }));

/** 화면의 자리를 푼 코드의 자리로 옮긴다. */
function sourceOffset(draft: CodeDraft, offset: number): number {
	const { code, source, lines } = draft;
	const row = lineAt(code, offset);
	const line = sourceLines(draft, { start: row, end: row + 1 }).start;
	const start = lineStarts(source.code)[line] ?? 0;
	const length = source.code.split("\n")[line]?.length ?? 0;
	return lines[row] === null ? start : start + Math.min(offset - (lineStarts(code)[row] ?? 0), length);
}

/** 글에 걸린 마크들의 자리. 이 편집기에서 걸 수 없는 마크는 저장이 거절되므로 뺀다. */
function markRanges(content: readonly Inline[], allowed: readonly string[]): TextEffectRange[] {
	let at = 0;
	return content.flatMap((part) => {
		if (part.type !== "text") return [];
		const from = at;
		at += part.text.length;
		return (part.marks ?? [])
			.filter(({ type }) => allowed.includes(type))
			.map(({ type, ...attrs }) => ({ name: type, attrs, from, to: at }));
	});
}

type FirstMark = Parameters<NonNullable<EditorCodeBlockConfig["onFirstMark"]>>[0];

/** 바꿀 속성. 적지 않은 것은 그대로다. */
export type CodeChange = Partial<Pick<CodeBlockAttrs, "title" | "lineNumbers" | "lines" | "rules">>;

type Host = Pick<EditorCodeBlockProps, "allowedCodeMarks" | "setAttrs" | "materialize">;

/** 메타에 적힌 파일 이름과 줄 번호까지 속성으로 옮긴 것. 메타에는 Monti가 읽지 않는 것만 남는다. */
const settledAttrs = ({ title, lineNumbers, meta }: ResolvedCodeBlock) => ({
	title,
	lineNumbers: lineNumbers || undefined,
	showLineNumbers: undefined,
	lnum: undefined,
	meta,
});

/** 같은 마크를 새로 건 자리(`added`)를 뺀 나머지. */
const uncovered = (range: TextEffectRange, added: readonly TextEffectRange[]): TextEffectRange[] =>
	added
		.filter(({ name }) => name === range.name)
		.reduce(
			(left, { from, to }) =>
				left
					.flatMap((each) => [
						{ ...each, to: Math.min(each.to, from) },
						{ ...each, from: Math.max(each.from, to) },
					])
					.filter((each) => each.from < each.to),
			[range],
		);

/** 표기를 푼 글과 속성에 바꿀 것을 합친다. */
function settled({ source }: CodeDraft, allowed: readonly string[], change: CodeChange, added: TextEffectRange[] = []) {
	const { code, language, lines, rules } = source;
	const structure = { ...(lines.length > 0 ? { lines } : {}), ...(rules.length > 0 ? { rules } : {}) };
	const kept = markRanges(source.content, allowed).flatMap((range) => uncovered(range, added));
	return {
		content: contentOf(code, [...kept, ...added]).filter((part) => part.type !== "text" || part.text !== ""),
		attrs: { language, ...settledAttrs(source), ...structure, ...change },
	};
}

/** 속성을 고친 블록. 표기가 남은 블록이면 표기를 푼 글(`content`)도 함께 적어야 한다. */
export const changedBlock = (
	draft: CodeDraft,
	allowed: readonly string[],
	change: CodeChange,
): { attrs: Readonly<Record<string, unknown>>; content?: Inline[] } =>
	draft.isRaw ? settled(draft, allowed, change) : { attrs: { ...settledAttrs(draft.source), ...change } };

/** 속성을 고친다. 표기가 남은 블록이면 표기를 푼 글과 함께 한 번에 적는다. */
export function writeAttrs(host: Host, draft: CodeDraft, change: CodeChange): boolean {
	const { attrs, content } = changedBlock(draft, host.allowedCodeMarks, change);
	return content ? host.materialize({ attrs, content }) : host.setAttrs(attrs);
}

/** 표기가 남은 블록에 처음 마크를 걸면, 표기를 푼 글의 같은 글자에 그 마크를 옮겨 건다. */
export function settleFirstMark({ block, allowedCodeMarks }: FirstMark) {
	const content = block.content ?? [];
	const code = codeOf(content);
	const draft = readDraft({ ...block, content: [{ type: "text", text: code }] }, code);
	if (!draft.isRaw) return null;
	const added = markRanges(content, allowedCodeMarks)
		.map((range) => ({ ...range, from: sourceOffset(draft, range.from), to: sourceOffset(draft, range.to) }))
		.filter(({ from, to }) => from < to);
	return settled(draft, allowedCodeMarks, {}, added);
}
