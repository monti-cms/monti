/** 동적 SQL 문장을 만드는 곳에서 문자열을 안전하게 넣는다. 세션의 standard_conforming_strings 설정과 무관하다. */
export function sqlString(value: string): string {
	return `E'${value.replaceAll("\\", "\\\\").replaceAll("'", "''")}'`;
}

/** DB 식별자를 큰따옴표로 묶는다. */
export function sqlName(value: string): string {
	return `"${value.replaceAll('"', '""')}"`;
}
