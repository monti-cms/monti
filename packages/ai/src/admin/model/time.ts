import type { Language } from "./types.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 대화 목록의 짧은 시각: 일주일 안이면 지난 시간(`3시간 전`), 그보다 오래면 날짜(`12월 3일`). */
export function shortTime(iso: string, now: number, language: Language): string {
	const time = new Date(iso);
	const passed = now - time.getTime();
	if (passed >= 7 * DAY) return new Intl.DateTimeFormat(language, { month: "short", day: "numeric" }).format(time);
	const relative = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
	if (passed >= DAY) return relative.format(-Math.floor(passed / DAY), "day");
	if (passed >= HOUR) return relative.format(-Math.floor(passed / HOUR), "hour");
	if (passed >= MINUTE) return relative.format(-Math.floor(passed / MINUTE), "minute");
	return language === "ko" ? "방금" : "now";
}
