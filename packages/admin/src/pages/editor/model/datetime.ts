const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** 날짜와 시각을 `<input type="datetime-local">`이 읽는 모양으로 적는다. 연도는 늘 네 자리다. */
function localText(date: Date): string {
	const day = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 오프셋 포함 ISO 문자열을 `<input type="datetime-local">`용 로컬 문자열로 바꾼다. */
export function isoToDatetimeLocal(value: unknown): string {
	if (typeof value !== "string" || value.trim() === "") return "";
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? "" : localText(parsed);
}

/**
 * `<input type="datetime-local">` 값을 브라우저 오프셋이 포함된 ISO 문자열로 바꾼다. 연도를 치는 동안 칸은 `0002`처럼 앞을 0으로
 * 채운 값을 주므로, 연도가 1000~9999가 아니면 아직 다 치지 않은 것으로 보고 바꾸지 않는다.
 */
export function datetimeLocalToIso(raw: string): string | undefined {
	if (!/^[1-9]\d{3}-\d{2}-\d{2}T/.test(raw)) return undefined;
	const parsed = new Date(raw);
	if (Number.isNaN(parsed.getTime())) return undefined;
	const local = localText(parsed);
	// 옛 시간대의 오프셋에는 초가 있다(1883년 전 뉴욕 -4:56:02). 내림해야 다시 읽을 때 1분 앞당겨지지 않는다.
	const offsetMin = Math.floor((Date.parse(`${local}Z`) - parsed.getTime()) / 60_000);
	const abs = Math.abs(offsetMin);
	return `${local}:00${offsetMin >= 0 ? "+" : "-"}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
