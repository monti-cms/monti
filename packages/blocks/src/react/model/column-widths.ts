const isRatio = (value: number) => Number.isFinite(value) && value > 0;

/** `"60,40"`처럼 쉼표로 나눈 열 너비 비율. 열마다 0보다 큰 수가 하나씩 있지 않으면 `null`이다. */
export function parseColumnWidths(value: string | undefined, count: number): number[] | null {
	const widths = value?.split(",").map(Number);
	return widths?.length === count && widths.every(isRatio) ? widths : null;
}

/** 열 너비 비율의 `grid-template-columns` 값. 비율을 쓸 수 없으면 `count`개를 고르게 나눈다. */
export function columnsGridTemplate(widths: readonly number[] | null, count: number): string {
	if (count <= 0) return "";
	if (widths?.length !== count || !widths.every(isRatio)) return `repeat(${count}, minmax(0, 1fr))`;
	return widths.map((width) => `minmax(0, ${width}fr)`).join(" ");
}
