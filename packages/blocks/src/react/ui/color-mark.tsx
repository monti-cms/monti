import type { MarkRenderProps } from "@monti-cms/render";
import type { z } from "zod";
import type { color } from "../../marks";
import { COLOR_NAMES } from "../../values";

export type ColorAttrs = z.input<typeof color.attrs>;

/** 허용한 색 이름. 그 밖의 값은 없는 것으로 친다. */
const colorOf = (value: unknown) => COLOR_NAMES.find((name) => name === value);

/** 글자 색과 배경 색. */
export function ColorMark({ attrs, children }: MarkRenderProps<ColorAttrs>) {
	return (
		<span className="monti-block-color" data-color={colorOf(attrs.color)} data-background={colorOf(attrs.background)}>
			{children}
		</span>
	);
}
