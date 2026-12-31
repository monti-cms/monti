import type { BlockRenderProps } from "@monti-cms/render";
import { ChevronRight } from "lucide-react";
import type { z } from "zod";
import type { collapsible } from "../../blocks";

export type CollapsibleAttrs = z.input<typeof collapsible.attrs>;

/** 제목이 없을 때 보일 글. */
export const NO_TITLE = "펼치기";

/** 제목을 눌러 여닫는 부분. */
export function Collapsible({ attrs, children }: BlockRenderProps<CollapsibleAttrs>) {
	return (
		<details className="monti-block monti-block-collapsible" open={Boolean(attrs.defaultOpen)}>
			<summary className="monti-block-collapsible-head">
				<ChevronRight aria-hidden="true" className="monti-block-collapsible-icon" />
				<span>{attrs.title || NO_TITLE}</span>
			</summary>
			<div className="monti-block-collapsible-body">{children}</div>
		</details>
	);
}
