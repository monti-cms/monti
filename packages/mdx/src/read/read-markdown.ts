import { DEFAULT_MAX_BYTES } from "../constants.ts";
import { InputError } from "../input-error.ts";
import { findKeptBlocks } from "../kept.ts";
import { withMontiError } from "../monti-error.ts";
import type { ReadMarkdownOptions, ReadMarkdownResult } from "../types.ts";
import { readBlocks } from "./blocks.ts";
import { createContext, type Place } from "./context.ts";
import { finishDrafts } from "./draft.ts";
import { readFrontmatter } from "./frontmatter.ts";
import { assertTableCells } from "./leaf-blocks.ts";
import { parseMarkdown } from "./parse.ts";
import { pairTags } from "./tags.ts";

const asIs = (line: string): string => line;

const ROOT: Place = { depth: 1, column: 1, unindent: asIs };

function assertReadable(source: string, maxBytes: number): void {
	if (new TextEncoder().encode(source).length > maxBytes) {
		throw new InputError(`입력이 ${maxBytes}바이트보다 크다`);
	}
	if (source.includes("\u0000")) throw new InputError("NUL 문자는 쓸 수 없다");
}

function read(input: string, options: ReadMarkdownOptions): ReadMarkdownResult {
	assertReadable(input, options.maxBytes ?? DEFAULT_MAX_BYTES);
	const source = input.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
	const root = parseMarkdown(source, options.mdx ?? true);
	const [first, ...rest] = root.children;
	const yaml = first?.type === "yaml" ? first : undefined;
	const context = createContext(source, root, options);
	assertTableCells(context.tables);
	const doc = finishDrafts(readBlocks(context, pairTags(yaml ? rest : root.children), ROOT));
	return { doc, frontmatter: yaml ? readFrontmatter(yaml.value) : {}, kept: findKeptBlocks(doc) };
}

/**
 * Markdown이나 MDX를 본문으로 읽는다. 옮길 수 없는 것은 원문 그대로 보존하고 `kept`로 알려 준다. 받아들일 수 없는 입력은
 * `BAD_REQUEST`로 거절하며, 메시지에 입력 내용을 적지 않는다.
 */
export function readMarkdown(source: string, options: ReadMarkdownOptions = {}): ReadMarkdownResult {
	return withMontiError(() => read(source, options));
}
