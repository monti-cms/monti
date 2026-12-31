const DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i;
const PREFIXED = /^0(?:x[\da-f]+|b[01]+|o[0-7]+)$/i;

/** 한 칸에 담는 자릿수. */
const WIDTH = 15;
const BASE = 10n ** BigInt(WIDTH);

/** 칸마다의 합. `place`번 칸의 `1`은 `BASE ** place`다. 지수는 얼마든지 길게 적을 수 있어 `bigint`로 센다. */
type Columns = Map<bigint, bigint>;

/** `Number()`가 받는 글을 반올림하지 않고 읽어 칸마다 더한다. 유한한 수가 아니면 `0`이다. */
function addTo(columns: Columns, text: string): void {
	const [, sign, whole = "", fraction = "", power = "0"] = DECIMAL.exec(text) ?? [];
	const digits = PREFIXED.test(text) ? String(BigInt(text)) : whole + fraction;
	// 끝자리를 칸의 경계에 맞춘다.
	const last = BigInt(power) - BigInt(fraction.length);
	const spare = ((last % BigInt(WIDTH)) + BigInt(WIDTH)) % BigInt(WIDTH);
	const padded = digits + "0".repeat(Number(spare));
	let place = (last - spare) / BigInt(WIDTH);
	for (let end = padded.length; end > 0; end -= WIDTH) {
		const part = BigInt(padded.slice(Math.max(0, end - WIDTH), end));
		if (part > 0n) columns.set(place, (columns.get(place) ?? 0n) + (sign === "-" ? -part : part));
		place += 1n;
	}
}

/** 적힌 수들의 합이 `0`보다 큰지. `number`로 읽으면 반올림되므로 적힌 글 그대로 정확히 더한다. 걸리는 시간은 글의 길이만 따른다. */
export function isSumPositive(texts: readonly string[]): boolean {
	const columns: Columns = new Map();
	for (const text of texts) addTo(columns, text);
	const count = BigInt(texts.length);
	let sum = 0n;
	let above = 0n;
	for (const [place, part] of [...columns].sort(([left], [right]) => (left < right ? 1 : -1))) {
		// 남은 칸의 합은 `count * BASE ** (place + 1)`보다 작다. 부호를 바꿀 수 없으면 멈춘다.
		const isDecided = sum !== 0n && (above - place > 1n || sum >= count || sum <= -count);
		if (isDecided) break;
		sum = sum * BASE + part;
		above = place;
	}
	return sum > 0n;
}
