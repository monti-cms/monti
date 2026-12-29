import type { Doc } from "@monti-cms/core";
import { withMontiError } from "./monti-error.ts";
import type { ToMdxOptions } from "./types.ts";
import { writeMdx } from "./write/write-mdx.ts";

/** 본문을 MDX 문자열로 쓴다. 같은 본문은 늘 같은 문자열이 되고, 다시 읽을 수 없는 입력은 `BAD_REQUEST`로 거절한다. */
export function toMdx(doc: Doc | null, options: ToMdxOptions = {}): string {
	return withMontiError(() => writeMdx(doc, options));
}
