/** 한 줄에 앞에서부터 세울 수 있는 것의 수. 다 들어가지 않으면 나머지를 여는 단추(`more`)의 자리를 남긴다. */
export function fitCount(
	widths: readonly number[],
	{ room, gap, more }: { room: number; gap: number; more: number },
): number {
	const widthOf = (count: number) => widths.slice(0, count).reduce((sum, width) => sum + width + gap, 0);
	if (widthOf(widths.length) - gap <= room) return widths.length;
	let count = widths.length - 1;
	while (count > 0 && widthOf(count) + more > room) count--;
	return count;
}
