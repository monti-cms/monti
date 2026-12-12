// 날짜와 시각을 적는 곳은 모두 이 함수들을 쓴다(list.md "언어 · 수정일 칸"): 올해면 "10. 26", 지난해면 "25. 10. 26",
// 온전한 때는 "2026. 11. 14 16:54". 관리자 화면 언어와 상관없이 같은 숫자 꼴이고, 시간대는 이 브라우저의 것이다.

const two = (value: number) => String(value).padStart(2, "0");

/** 목록 칸의 짧은 날짜: 올해(`now` 기준)면 해를 뺀다. */
export function shortDate(date: Date, now: Date): string {
	const day = `${two(date.getMonth() + 1)}. ${two(date.getDate())}`;
	return date.getFullYear() === now.getFullYear() ? day : `${two(date.getFullYear() % 100)}. ${day}`;
}

/** 줄이지 않은 때: 칸을 가리키면 툴팁이 말한다. */
export function fullDate(date: Date): string {
	return `${date.getFullYear()}. ${two(date.getMonth() + 1)}. ${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** 날짜 거르기의 시작: 오늘 0시, 7일 전, 30일 전. */
export function rangeStart(range: "today" | "7d" | "30d", now: Date): Date {
	const start = new Date(now);
	start.setHours(0, 0, 0, 0);
	if (range === "7d") start.setDate(start.getDate() - 6);
	if (range === "30d") start.setDate(start.getDate() - 29);
	return start;
}
