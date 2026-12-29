import type { Block, Doc } from "@monti-cms/core";
import { stringify } from "yaml";
import { MAX_BLOCK_DEPTH } from "../constants.ts";
import { InputError } from "../input-error.ts";
import type { MdxSyntax, ToMdxOptions } from "../types.ts";
import { assertSafeKey, assertSafeValue, type Value } from "../values.ts";
import { blockTree } from "./block-tree.ts";
import { footnoteLabels } from "./footnote-labels.ts";
import { serialize } from "./serialize.ts";

const SYNTAXES: readonly unknown[] = ["jsx", "directive"] satisfies MdxSyntax[];

/** 쓸 수 있는 문법인지 확인한다. */
export function assertSyntax(syntax: unknown): asserts syntax is MdxSyntax {
	if (!SYNTAXES.includes(syntax)) throw new InputError('syntax는 "jsx"나 "directive"여야 한다');
}

/** 다시 읽을 때 거절될 본문은 쓰지 않는다. */
function assertReadableBlocks(blocks: readonly Block[], depth: number): void {
	for (const block of blocks) {
		if (depth > MAX_BLOCK_DEPTH) throw new InputError(`본문은 ${MAX_BLOCK_DEPTH}단계보다 깊이 중첩할 수 없다`);
		for (const [key, value] of Object.entries(block)) {
			assertSafeKey(key);
			if (key === "children") assertReadableBlocks(block.children ?? [], depth + 1);
			else assertSafeValue(value);
		}
	}
}

function writeFrontmatter(frontmatter: Value): string {
	assertSafeValue(frontmatter);
	if (Object.keys(frontmatter).length === 0) return "";
	const yaml = stringify(frontmatter, {
		aliasDuplicateObjects: false,
		defaultKeyType: "PLAIN",
		defaultStringType: "QUOTE_DOUBLE",
		lineWidth: 0,
	});
	return `---\n${yaml}---\n`;
}

/** 본문과 프런트매터를 MDX로 쓴다. `core`의 런타임 없이 쓰는 관리자 화면을 위해 거절은 `InputError`로 알린다. */
export function writeMdx(doc: Doc | null, options: ToMdxOptions = {}): string {
	const { frontmatter = {}, mediaUrl, syntax = "jsx" } = options;
	assertSyntax(syntax);
	const blocks = doc?.blocks ?? [];
	assertReadableBlocks(blocks, 1);
	const head = writeFrontmatter(frontmatter);
	const children = blockTree({ syntax, mediaUrl, footnotes: footnoteLabels(blocks) }, blocks);
	const body = serialize({ type: "root", children }, syntax);
	return head && body ? `${head}\n${body}` : head + body;
}
