/** 오프셋 포함 ISO 문자열을 `<input type="datetime-local">`용 로컬 문자열로 바꾼다. */
export function isoToDatetimeLocal(value: unknown): string {
	if (typeof value !== "string" || value.trim() === "") return "";
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return "";
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

/** `<input type="datetime-local">` 값을 브라우저 오프셋이 포함된 ISO 문자열로 바꾼다. */
export function datetimeLocalToIso(raw: string): string | undefined {
	if (raw.trim() === "") return undefined;
	const parsed = new Date(raw);
	if (Number.isNaN(parsed.getTime())) return undefined;
	const offsetMin = -parsed.getTimezoneOffset();
	const sign = offsetMin >= 0 ? "+" : "-";
	const abs = Math.abs(offsetMin);
	const pad = (n: number) => String(n).padStart(2, "0");
	const hh = pad(Math.floor(abs / 60));
	const mm = pad(abs % 60);
	return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:00${sign}${hh}:${mm}`;
}
