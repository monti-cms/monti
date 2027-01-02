// 값을 화면의 말로: 날짜와 파일 크기. 말 한 벌(`ko.ts` · `en.ts`)이 제 언어로 부른다.

const asDate = (value: string | Date): Date => (value instanceof Date ? value : new Date(value));

/** 목록 · 편집의 날짜. 올해는 월·일, 그 밖의 해는 연도까지 지역 시간대로 적는다. */
export function shortDate(date: string | Date, language: string): string {
	const value = asDate(date);
	const year = value.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
	return new Intl.DateTimeFormat(language, { year, month: "2-digit", day: "2-digit" }).format(value).replace(/\.$/, "");
}

/** 원문 날짜 필드의 값(`2026. 12. 10. 오후 6:00`): 연도와 시각까지 적는다. */
export const dateTime = (date: string | Date, language: string): string =>
	new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(asDate(date));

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

/** 1분(ms). 이보다 짧으면 각 언어가 `방금`이라 부른다. */
export const MINUTE = 60_000;

const STEPS = [
	{ unit: "day", ms: 86_400_000 },
	{ unit: "hour", ms: 3_600_000 },
	{ unit: "minute", ms: MINUTE },
] as const;

/** 지난 시간(`2분 전`, `3 hours ago`): 1분 이상일 때 쓴다. 가장 큰 단위 하나로 내림한다. */
export function elapsed(ms: number, language: string): string {
	const step = STEPS.find((item) => ms >= item.ms) ?? STEPS[2];
	return new Intl.RelativeTimeFormat(language, { numeric: "always" }).format(-Math.floor(ms / step.ms), step.unit);
}

/** 언어 코드를 그 언어로 적은 이름으로(`ko` → `한국어`, 첫 글자 대문자). 브라우저가 모르는 코드면 `display`. */
export function localeName(code: string, display: string): string {
	try {
		const raw = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
		return raw.charAt(0).toLocaleUpperCase(code) + raw.slice(1);
	} catch {
		return display;
	}
}
