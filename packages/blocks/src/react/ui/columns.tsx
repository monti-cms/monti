import type { BlockRenderProps } from "@monti-cms/render";
import type { CSSProperties, ReactNode } from "react";
import type { z } from "zod";
import type { columns } from "../../blocks";
import { columnsGridTemplate, parseColumnWidths } from "../model/column-widths";

export type ColumnsAttrs = z.input<typeof columns.attrs>;

/** 나란히 놓인 열들의 비율. 스타일의 `--monti-columns`가 받는다. */
export const columnsStyle = (widths: string | undefined, count: number) =>
	({ "--monti-columns": columnsGridTemplate(parseColumnWidths(widths, count), count) }) as CSSProperties;

/** 나란히 놓이는 열들. 좁은 화면에서는 위아래로 쌓인다. */
export function Columns({ attrs, block, children }: BlockRenderProps<ColumnsAttrs>) {
	return (
		<div className="monti-block monti-block-columns" style={columnsStyle(attrs.widths, block.children?.length ?? 0)}>
			{children}
		</div>
	);
}

/** `columns` 안의 열 하나. */
export function Column({ children }: { children?: ReactNode }) {
	return <div className="monti-block-column">{children}</div>;
}
