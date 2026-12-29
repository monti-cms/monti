import type { AdminPluginContext } from "@monti-cms/admin";
import type { MdxSyntax } from "../../types.ts";
import { writeMdx } from "../../write/write-mdx.ts";

/** 초안을 MDX로 쓴 것. MDX로 쓸 수 없는 초안이면 `null`이다. */
export function sourceOf(draft: AdminPluginContext["draft"], syntax: MdxSyntax): string | null {
	try {
		return writeMdx(draft?.body ?? null, { frontmatter: draft?.fields, syntax });
	} catch {
		return null;
	}
}
