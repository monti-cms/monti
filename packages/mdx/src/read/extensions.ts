import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";
import type { Extension } from "micromark-util-types";
import { directiveSyntax } from "./directive-syntax.ts";
import { mdxSyntax } from "./syntax.ts";

/** 원문을 읽는 문법 한 벌. 읽기와 `MDX로 보기`가 같은 자리를 같은 문법으로 본다. 지시자 문법은 읽는 글마다 새로 만들어야 한다. */
export function markdownExtensions(isMdx: boolean): Extension[] {
	return [gfm(), directiveSyntax(), frontmatter(), ...(isMdx ? [mdxSyntax()] : [])];
}
