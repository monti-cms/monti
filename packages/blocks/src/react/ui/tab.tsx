import type { BlockRenderProps } from "@monti-cms/render";
import type { z } from "zod";
import type { tab } from "../../blocks";

/** `tabs` 안의 탭 하나. 이름은 `tabs`의 탭 막대가 보인다. */
export function Tab({ children }: Pick<BlockRenderProps<z.input<typeof tab.attrs>>, "children">) {
	return <div className="monti-block-tab">{children}</div>;
}
