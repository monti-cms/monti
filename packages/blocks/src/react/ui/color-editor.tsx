"use client";

import type { EditorMarkEditorProps } from "@monti-cms/admin";
import { Check } from "lucide-react";
import { COLOR_NAMES, type ColorName } from "../../values";
import type { ColorAttrs } from "./color-mark";

const COLOR_LABELS: Readonly<Record<ColorName, string>> = {
	gray: "회색",
	red: "빨강",
	orange: "주황",
	yellow: "노랑",
	green: "초록",
	blue: "파랑",
	purple: "보라",
	pink: "분홍",
};

const ROWS = [
	["color", "글자"],
	["background", "배경"],
] as const;

/** 글자 색과 배경 색을 고르는 색 칸 두 줄. */
export function ColorEditor({ attrs, apply }: EditorMarkEditorProps<ColorAttrs>) {
	return (
		<div className="monti-block-colors">
			{ROWS.map(([key, row]) => (
				<fieldset key={key} className="monti-block-colors-row" aria-label={row}>
					<span aria-hidden="true">{row}</span>
					{[undefined, ...COLOR_NAMES].map((name) => {
						const label = `${row} ${name ? COLOR_LABELS[name] : "기본"}`;
						return (
							<button
								key={label}
								type="button"
								className="monti-block-swatch"
								{...{ [`data-${key}`]: name ?? "" }}
								aria-label={label}
								title={label}
								aria-pressed={attrs[key] === name}
								onClick={() => apply({ [key]: name }, name ? undefined : { removeEmpty: true })}
							>
								{attrs[key] === name ? <Check aria-hidden="true" /> : null}
							</button>
						);
					})}
				</fieldset>
			))}
		</div>
	);
}
