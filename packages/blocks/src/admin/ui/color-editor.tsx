"use client";

import type { EditorMarkEditorProps } from "@monti-cms/admin";
import { Icon } from "@monti-cms/ui";
import { Check } from "lucide-react";
import type { ColorAttrs } from "../../react/ui/color-mark";
import { COLOR_NAMES, type ColorName } from "../../values";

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
								// `Tooltip`의 말풍선은 윗줄의 칸을 덮어 누르지 못하게 하고 창을 닫을 Escape도 먼저 받는다.
								title={label}
								aria-pressed={attrs[key] === name}
								onClick={() => apply({ [key]: name }, name ? undefined : { removeEmpty: true })}
							>
								{attrs[key] === name ? <Icon icon={Check} size="sm" /> : null}
							</button>
						);
					})}
				</fieldset>
			))}
		</div>
	);
}
