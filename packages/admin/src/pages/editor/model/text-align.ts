/** 글 블록의 정렬. */
export const TEXT_ALIGNS = ["left", "center", "right"] as const;

export type TextAlign = (typeof TEXT_ALIGNS)[number];

/** 쓸 수 있는 정렬 값. 다른 값이면 없는 것으로 본다. */
export const textAlignOf = (value: unknown): TextAlign | null => TEXT_ALIGNS.find((align) => align === value) ?? null;

/** 블록이나 노드의 속성 중 쓸 수 있는 정렬만 담은 묶음. 없으면 빈 묶음이라, 쓸 수 없는 값은 추가 속성에 그대로 남는다. */
export function alignAttrs(attrs: Record<string, unknown> | undefined): { align?: TextAlign } {
	const align = textAlignOf(attrs?.align);
	return align ? { align } : {};
}
