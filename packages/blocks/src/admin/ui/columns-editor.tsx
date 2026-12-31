"use client";

import type { EditorBlockViewProps } from "@monti-cms/admin";
import { Equal, Plus, Trash2 } from "lucide-react";
import { parseColumnWidths } from "../../react/model/column-widths";
import { Columns, type ColumnsAttrs, columnsStyle } from "../../react/ui/columns";
import { InlineText } from "./inline-text";
import { ToolButton } from "./tool-button";

/** 본문에서 고치는 열들. 열마다 위에 비율 칸이 있다. */
export function ColumnsEditor(props: EditorBlockViewProps<ColumnsAttrs>) {
	const { attrs, block, children, readOnly, setAttrs, addChild, removeChild } = props;
	if (readOnly) return <Columns {...props} />;
	const count = block.children?.length ?? 0;
	const ratios = parseColumnWidths(attrs.widths, count) ?? Array.from({ length: count }, () => 1);
	const cells = (block.children ?? []).map(({ id }, index) => ({
		key: id || String(index),
		name: `${index + 1}번 열`,
	}));
	const setRatio = (index: number, value: string) => {
		const widths = ratios.map((ratio, at) => (at === index ? value.trim() : ratio)).join(",");
		return parseColumnWidths(widths, count) !== null && setAttrs({ widths });
	};
	const tools = (
		<div>
			{attrs.widths === undefined ? null : (
				<ToolButton icon={Equal} label="같은 너비로" onClick={() => setAttrs({ widths: undefined })} />
			)}
			<ToolButton icon={Plus} label="열 추가" onClick={() => addChild?.("column", undefined, { widths: undefined })} />
		</div>
	);
	const style = columnsStyle(attrs.widths, count);
	return (
		<div className="monti-block">
			<div className="monti-block-columns-ratios">
				{cells.map(({ key, name }, index) => (
					<div key={key} style={{ flexGrow: ratios[index] }}>
						<div>
							<InlineText
								value={String(ratios[index])}
								label={`${name} 비율`}
								inputMode="decimal"
								onCommit={(value) => setRatio(index, value)}
							/>
							{count > 1 ? (
								<ToolButton
									icon={Trash2}
									label={`${name} 삭제`}
									onClick={() => removeChild?.(index, { widths: undefined })}
								/>
							) : null}
						</div>
						{index === count - 1 ? tools : null}
					</div>
				))}
				{count === 0 ? <div>{tools}</div> : null}
			</div>
			<div className="monti-block-columns" style={style}>
				{children}
			</div>
		</div>
	);
}
