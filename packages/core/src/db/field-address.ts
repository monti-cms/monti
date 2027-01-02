/** 조건부 하위 값이 저장되는 실제 열 이름. */
export function conditionalColumn(key: string, option: string, sub: string): string {
	return `${key}__${option}__${sub}`;
}

/** 조건부 하위 참조의 저장 경로: _rels와 미디어 사용처가 공유한다. */
export function conditionalPath(key: string, option: string, sub: string): string {
	return `${key}.${option}.${sub}`;
}
