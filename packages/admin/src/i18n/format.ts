// 값을 화면의 말로: 날짜와 파일 크기. 말 한 벌(`ko.ts` · `en.ts`)이 제 언어로 부른다.

/** 목록 · 편집의 날짜(`12. 10`). */
export const shortDate = (date: Date, language: string): string =>
	new Intl.DateTimeFormat(language, { month: "2-digit", day: "2-digit" }).format(date);

const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;

/** 파일 크기(`471KB`, `2.3MB`): 1024마다 단위를 올리고, 소수는 한 자리까지. */
export function fileSize(bytes: number, language: string): string {
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit += 1;
	}
	return new Intl.NumberFormat(language, {
		style: "unit",
		unit: UNITS[unit],
		unitDisplay: "short",
		maximumFractionDigits: unit === 0 ? 0 : 1,
	}).format(value);
}
