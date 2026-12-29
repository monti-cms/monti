import type { Literal, Nodes, Root, Text } from "mdast";
import { directiveFromMarkdown } from "mdast-util-directive";
import { type CompileContext, type Extension, fromMarkdown, type Handle, type Token } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";
import { InputError } from "../input-error.ts";
import { assertSafeKey } from "../values.ts";
import { directiveSyntax } from "./directive-syntax.ts";
import { parseTag, type Tag } from "./literal.ts";
import { mdxSyntax } from "./syntax.ts";

/** JSX 태그 하나. 짝은 트리를 읽을 때 형제끼리 맞춘다(`tags.ts`). */
interface JsxTag extends Literal {
	type: "jsxTag";
	tag: Tag;
	/** 줄 전체를 태그로만 채운 블록 자리의 태그인지. */
	isBlock: boolean;
}

/** MDX 표현식이나 ESM 문. */
interface MdxSource extends Literal {
	type: "mdxSource";
}

declare module "mdast" {
	interface RootContentMap {
		jsxTag: JsxTag;
		mdxSource: MdxSource;
	}
	interface PhrasingContentMap {
		jsxTag: JsxTag;
		mdxSource: MdxSource;
	}
}

function enterTag(this: CompileContext, token: Token, isBlock: boolean): void {
	const value = this.sliceSerialize(token);
	this.enter({ type: "jsxTag", value, tag: parseTag(value), isBlock }, token);
}

function enterBlockTag(this: CompileContext, token: Token): undefined {
	enterTag.call(this, token, true);
}

function enterInlineTag(this: CompileContext, token: Token): undefined {
	enterTag.call(this, token, false);
}

function enterSource(this: CompileContext, token: Token): undefined {
	this.enter({ type: "mdxSource", value: this.sliceSerialize(token) }, token);
}

function exitNode(this: CompileContext, token: Token): undefined {
	this.exit(token);
}

const MDX_TREE: Extension = {
	enter: {
		mdxFlowExpression: enterSource,
		mdxTextExpression: enterSource,
		mdxjsEsm: enterSource,
		mdxJsxFlowTag: enterBlockTag,
		mdxJsxTextTag: enterInlineTag,
	},
	exit: {
		mdxFlowExpression: exitNode,
		mdxTextExpression: exitNode,
		mdxjsEsm: exitNode,
		mdxJsxFlowTag: exitNode,
		mdxJsxTextTag: exitNode,
	},
};

/** 글에 우연히 든 `:이름`(`10:30`)은 지시자가 아니라 글이다. */
function exitTextDirective(this: CompileContext, token: Token): undefined {
	const node = this.stack.at(-1);
	this.exit(token);
	const parent = this.stack.at(-1);
	if (node?.type !== "textDirective" || !parent || !("children" in parent)) return;
	if (node.children.length > 0 || Object.keys(node.attributes ?? {}).length > 0) return;
	const text: Text = { type: "text", value: this.sliceSerialize(token), position: node.position };
	(parent.children as Nodes[])[parent.children.length - 1] = text;
}

/** 지시자 확장은 속성을 일반 객체에 대입해 `__proto__`가 조용히 사라지므로, 이름을 읽는 자리에서 먼저 확인한다. */
function directiveTree(): Extension {
	const extension = directiveFromMarkdown();
	const exit: Extension["exit"] = { ...extension.exit, directiveText: exitTextDirective };
	for (const token of [
		"directiveContainerAttributeName",
		"directiveLeafAttributeName",
		"directiveTextAttributeName",
	] as const) {
		const original = exit[token];
		if (original) exit[token] = checkedName(original);
	}
	return { ...extension, exit };
}

function checkedName(original: Handle): Handle {
	return function exitName(token) {
		assertSafeKey(this.sliceSerialize(token));
		original.call(this, token);
	};
}

/** GFM 확장은 트리를 만든 뒤 글에서 주소를 다시 찾아 이스케이프한 주소까지 링크로 바꾼다. 문법이 찾은 링크만 둔다. */
function gfmTree(): Extension[] {
	return gfmFromMarkdown().map(({ transforms: _transforms, ...extension }) => extension);
}

/** 원문을 mdast 트리로 읽는다. 파서의 오류에는 원문이 섞일 수 있어 고정된 메시지로 바꾼다. */
export function parseMarkdown(source: string, isMdx: boolean): Root {
	try {
		return fromMarkdown(source, {
			extensions: [gfm(), directiveSyntax(), frontmatter(), ...(isMdx ? [mdxSyntax()] : [])],
			mdastExtensions: [gfmTree(), directiveTree(), frontmatterFromMarkdown(), MDX_TREE],
		});
	} catch (error) {
		if (error instanceof InputError || error instanceof RangeError) throw error;
		throw new InputError(isMdx ? "MDX 문법을 해석할 수 없다" : "Markdown을 해석할 수 없다");
	}
}

/** 노드의 원문 범위. */
export interface Span {
	start: number;
	end: number;
}

export function spanOf(node: Nodes): Span {
	return { start: node.position?.start.offset ?? 0, end: node.position?.end.offset ?? 0 };
}
