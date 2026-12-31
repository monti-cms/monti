"use client";

import type { BlockRenderProps } from "@monti-cms/render";
import { Children, useId, useState } from "react";
import type { z } from "zod";
import type { tabs } from "../../blocks";
import { defaultTab, TabList, tabItems } from "./tab-list";

export type TabsAttrs = z.input<typeof tabs.attrs>;

/** 한 번에 하나씩 보이는 탭들. 보이지 않는 탭의 글도 문서에 남아 검색된다. */
export function Tabs({ attrs, block, children }: BlockRenderProps<TabsAttrs>) {
	const items = tabItems(block);
	const [shown, setShown] = useState(() => defaultTab(items, attrs.defaultValue));
	const id = useId();
	const idOf = (part: string, index: number) => `${id}${part}-${index}`;
	return (
		<div className="monti-block monti-block-tabs">
			<TabList items={items} shown={shown} onShow={setShown} idOf={idOf} />
			{Children.map(children, (panel, index) => (
				<div
					role="tabpanel"
					id={idOf("panel", index)}
					className="monti-block-tabs-body"
					aria-labelledby={idOf("tab", index)}
					hidden={index !== shown}
				>
					{panel}
				</div>
			))}
		</div>
	);
}
