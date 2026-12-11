/** 실행 전후 시각을 재 두고, 돌려받은 값이 그 사이(양 끝 포함)의 시각인지 보는 검사. */
export function between(before: Date, after: Date): (value: unknown) => boolean {
	return (value) => value instanceof Date && value >= before && value <= after;
}
